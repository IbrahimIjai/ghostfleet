pragma solidity ^0.8.27;

import {Clones} from "@openzeppelin-accounts/contracts/proxy/Clones.sol";
import {Account} from "@openzeppelin-accounts/contracts/account/Account.sol";
import {ERC4337Utils} from "@openzeppelin-accounts/contracts/account/utils/draft-ERC4337Utils.sol";
import {PackedUserOperation, IEntryPoint} from "@openzeppelin-accounts/contracts/interfaces/draft-IERC4337.sol";
import {SignerECDSA} from "@openzeppelin-accounts/contracts/utils/cryptography/signers/SignerECDSA.sol";
import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaConfig, ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {GhostFleet} from "./GhostFleet.sol";

contract PlayerWallet is Account, SignerECDSA, ZamaEthereumConfig {
    error Unauthorized();
    error InvalidSession();
    error InvalidMatch();
    error RefundFailed();

    event SessionChanged(address indexed key, uint48 expiresAt);

    GhostFleet private game;
    address private factory;
    address private owner;
    uint48 private expiresAt;

    constructor() SignerECDSA(address(0)) {
        factory = address(this);
    }

    function predict(GhostFleet engine, address user) public view returns (address) {
        return Clones.predictDeterministicAddress(factory, keccak256(abi.encode(engine, user)), factory);
    }

    function start(GhostFleet engine, address key, uint256 id, address invited)
        external
        payable
        returns (address account)
    {
        if (factory != address(this)) revert Unauthorized();
        if (predict(engine, msg.sender).code.length != 0) revert InvalidMatch();
        account = Clones.cloneDeterministic(address(this), keccak256(abi.encode(engine, msg.sender)));
        PlayerWallet(payable(account)).initialize{value: msg.value}(engine, msg.sender, key, id, invited);
    }

    function initialize(GhostFleet engine, address user, address key, uint256 id, address invited) external payable {
        if (factory != address(0)) revert Unauthorized();
        factory = msg.sender;
        if (address(this) != predict(engine, user)) revert Unauthorized();
        owner = user;
        game = engine;
        FHE.setCoprocessor(ZamaConfig.getEthereumCoprocessorConfig());
        FHE.delegateUserDecryptionWithoutExpiration(user, address(engine));
        _authorize(key);
        _play(id, invited);
    }

    function play(uint256 id, address invited) external player {
        _play(id, invited);
    }

    function _play(uint256 id, address invited) private {
        if (id == 0) {
            if (invited == owner) revert InvalidMatch();
            game.createGame(invited == address(0) ? address(0) : predict(game, invited));
        } else {
            if (invited != address(0) || game.getGame(id).creator.wallet == owner) revert InvalidMatch();
            game.joinGame(id);
        }
    }

    modifier participant(uint256 id) {
        GhostFleet.Game memory room = game.getGame(id);
        if (room.creator.wallet != address(this) && room.challenger.wallet != address(this)) revert InvalidMatch();
        _;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    modifier player() {
        if (msg.sender != owner && msg.sender != address(entryPoint())) revert Unauthorized();
        _;
    }

    function entryPoint() public pure override returns (IEntryPoint) {
        return ERC4337Utils.ENTRYPOINT_V08;
    }

    function _validateUserOp(PackedUserOperation calldata op, bytes32 opHash, bytes calldata signature)
        internal
        override
        returns (uint256)
    {
        if (op.callData.length < 4 || signer() == address(0) || op.paymasterAndData.length != 0) {
            return ERC4337Utils.SIG_VALIDATION_FAILED;
        }
        bytes4 method = bytes4(op.callData[:4]);
        if (
            method != this.play.selector && method != this.fire.selector && method != this.submitFleet.selector
                && method != this.finalizeFleet.selector && method != this.finalizeBoth.selector
                && method != this.resolveShot.selector && method != this.claimTimeout.selector
        ) {
            return ERC4337Utils.SIG_VALIDATION_FAILED;
        }
        return ERC4337Utils.packValidationData(
            super._validateUserOp(op, opHash, signature) == ERC4337Utils.SIG_VALIDATION_SUCCESS, 0, expiresAt
        );
    }

    function details() external view returns (address, address, address, uint48) {
        return (owner, address(game), signer(), expiresAt);
    }

    function renew(address key) external payable onlyOwner {
        _authorize(key);
    }

    function _authorize(address key) private {
        if (key == address(0) || key == owner || key.code.length != 0 || msg.value > 0.00001 ether) {
            revert InvalidSession();
        }
        _setSigner(key);
        expiresAt = uint48(block.timestamp + 2 hours);
        emit SessionChanged(key, expiresAt);
    }

    function revoke() external onlyOwner {
        _setSigner(address(0));
        expiresAt = 0;
        emit SessionChanged(address(0), 0);
        uint256 deposit = entryPoint().balanceOf(address(this));
        if (deposit != 0) entryPoint().withdrawTo(payable(owner), deposit);
        if (address(this).balance != 0) {
            (bool sent,) = payable(owner).call{value: address(this).balance}("");
            if (!sent) revert RefundFailed();
        }
    }

    function submitFleet(uint256 matchId, GhostFleet.Ship[3] calldata ships, bytes calldata proof) external player {
        game.submitFleet(matchId, ships, proof);
    }

    function finalizeFleet(uint256 matchId, address wallet, uint64 draftId, bool valid, bytes calldata proof)
        external
        player
        participant(matchId)
    {
        game.finalizeFleet(matchId, wallet, draftId, valid, proof);
    }

    function finalizeBoth(uint256 matchId, uint64[2] calldata drafts, bool[2] calldata valid, bytes[2] calldata proofs)
        external
        player
        participant(matchId)
    {
        GhostFleet.Game memory room = game.getGame(matchId);
        game.finalizeFleet(matchId, room.creator.wallet, drafts[0], valid[0], proofs[0]);
        game.finalizeFleet(matchId, room.challenger.wallet, drafts[1], valid[1], proofs[1]);
    }

    function fire(uint256 matchId, uint8 cell) external player {
        game.fire(matchId, cell);
    }

    function resolveShot(uint256 matchId, uint64 shotId, bool hit, bytes calldata proof)
        external
        player
        participant(matchId)
    {
        game.resolveShot(matchId, shotId, hit, proof);
    }

    function resign(uint256 matchId) external onlyOwner {
        game.resign(matchId);
    }

    function claimTimeout(uint256 matchId) external player participant(matchId) {
        game.claimTimeout(matchId);
    }
}
