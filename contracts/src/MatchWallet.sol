pragma solidity ^0.8.27;

import {Account} from "@openzeppelin-accounts/contracts/account/Account.sol";
import {ERC4337Utils} from "@openzeppelin-accounts/contracts/account/utils/draft-ERC4337Utils.sol";
import {PackedUserOperation, IEntryPoint} from "@openzeppelin-accounts/contracts/interfaces/draft-IERC4337.sol";
import {SignerECDSA} from "@openzeppelin-accounts/contracts/utils/cryptography/signers/SignerECDSA.sol";
import {FHE} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {GhostFleet} from "./GhostFleet.sol";

contract MatchWallet is Account, SignerECDSA, ZamaEthereumConfig {
    error Unauthorized();
    error InvalidSession();
    error InvalidMatch();
    error RefundFailed();

    event SessionChanged(address indexed key, uint48 expiresAt);

    GhostFleet private game;
    uint256 private matchId;
    address private owner;
    uint48 private expiresAt;

    constructor(GhostFleet engine, uint256 joinId, address invited, address key) payable SignerECDSA(key) {
        owner = msg.sender;
        game = engine;
        if (joinId == 0) {
            if (invited == owner) revert InvalidMatch();
            matchId = game.createGame(invited);
        } else {
            GhostFleet.Game memory room = game.getGame(joinId);
            if (room.creator.wallet == owner || (room.invited != address(0) && room.invited != owner)) {
                revert InvalidMatch();
            }
            matchId = joinId;
        }
        FHE.delegateUserDecryptionWithoutExpiration(owner, address(engine));
        _authorize(key);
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
            method != this.fire.selector && method != this.submitFleet.selector && method != this.finalizeFleet.selector
                && method != this.finalizeBoth.selector && method != this.resolveShot.selector
                && method != this.claimTimeout.selector
        ) {
            return ERC4337Utils.SIG_VALIDATION_FAILED;
        }
        return ERC4337Utils.packValidationData(
            super._validateUserOp(op, opHash, signature) == ERC4337Utils.SIG_VALIDATION_SUCCESS, 0, expiresAt
        );
    }

    function details() external view returns (address, address, uint256, address, uint48) {
        return (owner, address(game), matchId, signer(), expiresAt);
    }

    function joinMatch() external onlyOwner {
        if (matchId == 0) revert InvalidMatch();
        GhostFleet.Game memory room = game.getGame(matchId);
        if (room.invited == address(0)) {
            game.joinGame(matchId);
        } else {
            game.joinGameByWallet(matchId);
        }
    }

    function renew(address key) external payable onlyOwner {
        if (game.getGame(matchId).phase >= GhostFleet.Phase.Finished) revert InvalidMatch();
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

    function submitFleet(GhostFleet.Ship[3] calldata ships, bytes calldata proof) external player {
        game.submitFleet(matchId, ships, proof);
    }

    function finalizeFleet(address wallet, uint64 draftId, bool valid, bytes calldata proof) external player {
        game.finalizeFleet(matchId, wallet, draftId, valid, proof);
    }

    function finalizeBoth(uint64[2] calldata drafts, bool[2] calldata valid, bytes[2] calldata proofs) external player {
        GhostFleet.Game memory room = game.getGame(matchId);
        game.finalizeFleet(matchId, room.creator.wallet, drafts[0], valid[0], proofs[0]);
        game.finalizeFleet(matchId, room.challenger.wallet, drafts[1], valid[1], proofs[1]);
    }

    function fire(uint8 cell) external player {
        game.fire(matchId, cell);
    }

    function resolveShot(uint64 shotId, bool hit, bytes calldata proof) external player {
        game.resolveShot(matchId, shotId, hit, proof);
    }

    function resign() external onlyOwner {
        game.resign(matchId);
    }

    function claimTimeout() external player {
        game.claimTimeout(matchId);
    }
}
