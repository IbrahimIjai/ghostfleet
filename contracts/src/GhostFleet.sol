// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, euint64, externalEbool, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

interface IMatchWalletDetails {
    function details() external view returns (address, address, uint256, address, uint48);
}

contract GhostFleet is ZamaEthereumConfig {
    enum Phase {
        Waiting,
        Placement,
        Active,
        ShotPending,
        Finished,
        Cancelled
    }

    struct Ship {
        externalEuint8 x;
        externalEuint8 y;
        externalEbool vertical;
    }

    struct Player {
        address wallet;
        bool ready;
        uint8 hits;
        uint64 shots;
        uint64 impacts;
        uint64 draftId;
        euint64 board;
        ebool validity;
    }

    struct Game {
        Player creator;
        Player challenger;
        address invited;
        Phase phase;
        uint256 deadline;
        address turn;
        address winner;
        uint64 shotId;
        uint8 cell;
        ebool result;
    }

    uint256 public gameCount;
    mapping(uint256 => Game) private games;
    uint64 private requestCount;
    uint256 public constant WINDOW = 30 minutes;
    uint256 public constant RECOVERY = 60 minutes;
    uint8 public constant TARGET = 7;

    error WrongPhase();
    error Unauthorized();
    error Expired();
    error TooEarly();
    error InvalidCell();
    error InvalidDraft();
    error StaleRequest();
    error UnknownGame();

    event GameCreated(uint256 indexed id, address indexed creator, address indexed invited);
    event PlayerJoined(uint256 indexed id, address indexed challenger);
    event FleetValidationPending(uint256 indexed id, address indexed player, uint64 draftId, bytes32 handle);
    event FleetAccepted(uint256 indexed id, address indexed player);
    event FleetRejected(uint256 indexed id, address indexed player);
    event ShotPending(uint256 indexed id, uint64 indexed shotId, address indexed attacker, uint8 cell, bytes32 handle);
    event ShotResolved(uint256 indexed id, uint64 indexed shotId, address indexed attacker, uint8 cell, bool hit);
    event GameFinished(uint256 indexed id, address indexed winner);
    event GameCancelled(uint256 indexed id);

    function getGame(uint256 id) external view returns (Game memory) {
        return _game(id);
    }

    function _game(uint256 id) private view returns (Game storage g) {
        g = games[id];
        if (g.creator.wallet == address(0)) revert UnknownGame();
    }

    function _requirePhase(Game storage g, Phase phase) private view {
        if (g.phase != phase) revert WrongPhase();
        if (block.timestamp >= g.deadline) revert Expired();
    }

    function _player(Game storage g, address wallet) private view returns (Player storage) {
        if (wallet == g.creator.wallet) return g.creator;
        if (wallet != address(0) && wallet == g.challenger.wallet) return g.challenger;
        revert Unauthorized();
    }

    function _other(Game storage g, address wallet) private view returns (Player storage) {
        return wallet == g.creator.wallet ? g.challenger : g.creator;
    }

    function createGame(address invited) external returns (uint256 id) {
        if (invited == msg.sender) revert Unauthorized();
        id = ++gameCount;
        Game storage g = games[id];
        g.creator.wallet = msg.sender;
        g.invited = invited;
        g.deadline = block.timestamp + WINDOW;
        emit GameCreated(id, msg.sender, invited);
    }

    function joinGame(uint256 id) external {
        Game storage g = _game(id);
        _requirePhase(g, Phase.Waiting);
        if (msg.sender == g.creator.wallet || (g.invited != address(0) && msg.sender != g.invited)) {
            revert Unauthorized();
        }
        _join(id, g, msg.sender);
    }

    function joinGameByWallet(uint256 id) external {
        Game storage g = _game(id);
        _requirePhase(g, Phase.Waiting);
        if (msg.sender.code.length == 0) revert Unauthorized();
        try IMatchWalletDetails(msg.sender).details() returns (
            address owner, address engine, uint256 matchId, address, uint48
        ) {
            if (engine != address(this) || matchId != id) revert Unauthorized();
            if (g.invited != address(0) && g.invited != owner) revert Unauthorized();
        } catch {
            revert Unauthorized();
        }
        _join(id, g, msg.sender);
    }

    function _join(uint256 id, Game storage g, address challenger) private {
        g.challenger.wallet = challenger;
        g.phase = Phase.Placement;
        g.deadline = block.timestamp + WINDOW;
        emit PlayerJoined(id, challenger);
    }

    function _ship(Ship calldata ship, bytes calldata proof, uint8 length) private returns (euint64 mask, ebool valid) {
        euint8 x = FHE.fromExternal(ship.x, proof);
        euint8 y = FHE.fromExternal(ship.y, proof);
        ebool vertical = FHE.fromExternal(ship.vertical, proof);
        ebool inside = FHE.and(FHE.lt(x, 8), FHE.lt(y, 8));
        valid = FHE.and(inside, FHE.le(FHE.select(vertical, y, x), 8 - length));
        euint64 base =
            FHE.select(vertical, FHE.asEuint64(length == 3 ? 0x10101 : 0x101), FHE.asEuint64(length == 3 ? 7 : 3));
        mask = FHE.shl(base, FHE.add(FHE.shl(y, 3), x));
    }

    function _publish(ebool value, uint64 requestId) private returns (ebool result) {
        result = FHE.and(value, FHE.eq(FHE.asEuint64(requestId), requestId));
        FHE.allowThis(result);
        FHE.makePubliclyDecryptable(result);
    }

    function submitFleet(uint256 id, Ship[3] calldata ships, bytes calldata proof) external {
        Game storage g = _game(id);
        _requirePhase(g, Phase.Placement);
        Player storage p = _player(g, msg.sender);
        if (p.ready || p.draftId != 0 || proof.length == 0) revert InvalidDraft();
        (euint64 board, ebool valid) = _ship(ships[0], proof, 3);
        for (uint256 i = 1; i < 3; ++i) {
            (euint64 mask, ebool fits) = _ship(ships[i], proof, 2);
            ebool separate = FHE.eq(FHE.and(board, mask), 0);
            valid = FHE.and(valid, FHE.and(fits, separate));
            board = FHE.or(board, mask);
        }
        FHE.allowThis(board);
        p.board = board;
        p.draftId = ++requestCount;
        p.validity = _publish(valid, p.draftId);
        emit FleetValidationPending(id, msg.sender, p.draftId, ebool.unwrap(p.validity));
    }

    function _verify(ebool result, bool value, bytes calldata proof) private {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = ebool.unwrap(result);
        FHE.checkSignatures(handles, abi.encode(value), proof);
    }

    function finalizeFleet(uint256 id, address player, uint64 draftId, bool valid, bytes calldata proof) external {
        Game storage g = _game(id);
        _requirePhase(g, Phase.Placement);
        Player storage p = _player(g, player);
        if (draftId == 0 || draftId != p.draftId) revert StaleRequest();
        _verify(p.validity, valid, proof);
        p.ready = valid;
        _clearDraft(p);
        if (!valid) {
            emit FleetRejected(id, player);
            return;
        }
        FHE.allow(p.board, player);
        emit FleetAccepted(id, player);
        if (g.creator.ready && g.challenger.ready) {
            g.turn = g.creator.wallet;
            g.phase = Phase.Active;
            g.deadline = block.timestamp + WINDOW;
        }
    }

    function _clearDraft(Player storage p) private {
        p.draftId = 0;
        p.validity = ebool.wrap(0);
        if (!p.ready) p.board = euint64.wrap(0);
    }

    function fire(uint256 id, uint8 cell) external {
        Game storage g = _game(id);
        _requirePhase(g, Phase.Active);
        if (msg.sender != g.turn) revert Unauthorized();
        Player storage p = _player(g, msg.sender);
        uint64 bit = uint64(1) << cell;
        if (cell >= 64 || p.shots & bit != 0) revert InvalidCell();
        p.shots |= bit;
        g.cell = cell;
        g.phase = Phase.ShotPending;
        g.shotId = ++requestCount;
        g.deadline = block.timestamp + RECOVERY;
        ebool hit = FHE.ne(FHE.and(_other(g, msg.sender).board, bit), 0);
        g.result = _publish(hit, g.shotId);
        emit ShotPending(id, g.shotId, msg.sender, cell, ebool.unwrap(g.result));
    }

    function resolveShot(uint256 id, uint64 shotId, bool hit, bytes calldata proof) external {
        Game storage g = _game(id);
        _requirePhase(g, Phase.ShotPending);
        if (shotId != g.shotId) revert StaleRequest();
        _verify(g.result, hit, proof);
        Player storage p = _player(g, g.turn);
        if (hit) {
            p.impacts |= uint64(1) << g.cell;
            ++p.hits;
        }
        emit ShotResolved(id, shotId, g.turn, g.cell, hit);
        _clearShot(g);
        if (p.hits == TARGET) {
            _finish(id, g, g.turn);
        } else {
            g.turn = _other(g, g.turn).wallet;
            g.phase = Phase.Active;
            g.deadline = block.timestamp + WINDOW;
        }
    }

    function _clearShot(Game storage g) private {
        g.shotId = 0;
        g.cell = 0;
        g.result = ebool.wrap(0);
    }

    function resign(uint256 id) external {
        Game storage g = _game(id);
        if (g.phase >= Phase.Finished) revert WrongPhase();
        if (block.timestamp >= g.deadline) revert Expired();
        _player(g, msg.sender);
        _finish(id, g, _other(g, msg.sender).wallet);
    }

    function claimTimeout(uint256 id) external {
        Game storage g = _game(id);
        if (g.phase >= Phase.Finished) revert WrongPhase();
        if (block.timestamp < g.deadline) revert TooEarly();
        if (g.phase == Phase.Active) {
            address waiting = _other(g, g.turn).wallet;
            if (msg.sender != waiting) revert Unauthorized();
            _finish(id, g, waiting);
        } else {
            _finish(id, g, address(0));
        }
    }

    function _finish(uint256 id, Game storage g, address winner) private {
        if (g.shotId != 0) {
            _player(g, g.turn).shots &= ~(uint64(1) << g.cell);
            _clearShot(g);
        }
        if (g.creator.draftId != 0) _clearDraft(g.creator);
        if (g.challenger.draftId != 0) _clearDraft(g.challenger);
        g.turn = address(0);
        g.deadline = 0;
        if (winner == address(0)) {
            g.phase = Phase.Cancelled;
            emit GameCancelled(id);
        } else {
            g.phase = Phase.Finished;
            g.winner = winner;
            emit GameFinished(id, winner);
        }
    }
}
