// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FhevmTest} from "forge-fhevm/FhevmTest.sol";
import {InputProofHelper} from "forge-fhevm/InputProofHelper.sol";
import {aclAdd, inputVerifierAdd, hcuLimitAdd} from "@fhevm/host-contracts/addresses/FHEVMHostAddresses.sol";
import {FheType} from "@fhevm/host-contracts/contracts/shared/FheType.sol";
import {externalEbool, externalEuint8, ebool, euint64} from "encrypted-types/EncryptedTypes.sol";
import {GhostFleet} from "../src/GhostFleet.sol";

import {HCULimit} from "@fhevm/host-contracts/contracts/HCULimit.sol";
import {EmptyUUPSProxy} from "@fhevm/host-contracts/contracts/emptyProxy/EmptyUUPSProxy.sol";

/// Retain standard depth and total checks. Accumulate a copy across isolated test calls.
contract MeterReader is HCULimit {
    uint256 public total;

    function _updateAndVerifyHCUTransactionLimit(uint256 amount) internal override {
        super._updateAndVerifyHCUTransactionLimit(amount);
        total += amount;
    }
}

contract GhostFleetTest is FhevmTest {
    GhostFleet duel;
    Account alice;
    Account bob;
    uint256 id;
    uint256 nonce;

    function setUp() public override {
        super.setUp();
        duel = new GhostFleet();
        alice = makeAccount("creator");
        bob = makeAccount("guest");
        vm.prank(alice.addr);
        id = duel.createGame(bob.addr);
    }

    function game() internal view returns (GhostFleet.Game memory) {
        return duel.getGame(id);
    }

    function join() internal {
        vm.prank(bob.addr);
        duel.joinGame(id);
    }

    // Extend forge-fhevm's single-input helper to the SDK's one proof for nine typed inputs.
    function inputs(address user, uint8[9] memory values)
        internal
        returns (GhostFleet.Ship[3] memory ships, bytes memory proof)
    {
        bytes32[] memory handles = new bytes32[](9);
        bytes memory blob = abi.encode(values, ++nonce);
        for (uint8 i = 0; i < 9; i++) {
            FheType kind = i % 3 == 2 ? FheType.Bool : FheType.Uint8;
            bytes32 h = InputProofHelper.computeInputHandle(blob, i, kind, aclAdd, uint64(block.chainid));
            handles[i] = h;
            _plaintexts[h] = values[i];
            if (i % 3 == 0) ships[i / 3].x = externalEuint8.wrap(h);
            if (i % 3 == 1) ships[i / 3].y = externalEuint8.wrap(h);
            if (i % 3 == 2) ships[i / 3].vertical = externalEbool.wrap(h);
        }
        bytes32 domain = InputProofHelper.computeInputVerifierDomainSeparator(inputVerifierAdd, block.chainid);
        bytes32 digest = InputProofHelper.computeInputVerificationDigest(
            handles, user, address(duel), block.chainid, EMPTY_EXTRA_DATA, domain
        );
        bytes[] memory signatures = new bytes[](1);
        signatures[0] = _signDigest(MOCK_INPUT_SIGNER_PK, digest);
        proof = InputProofHelper.assembleInputProof(handles, signatures, EMPTY_EXTRA_DATA);
    }

    function layout() internal pure returns (uint8[9] memory) {
        return [uint8(0), 0, 0, 7, 6, 1, 4, 4, 0];
    }

    function submit(address user, uint8[9] memory values) internal returns (GhostFleet.Player memory) {
        (GhostFleet.Ship[3] memory ships, bytes memory proof) = inputs(user, values);
        vm.prank(user);
        duel.submitFleet(id, ships, proof);
        return user == alice.addr ? game().creator : game().challenger;
    }

    function reveal(ebool value) internal returns (bool clear, bytes memory proof) {
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = ebool.unwrap(value);
        (uint256[] memory result,) = publicDecrypt(handles);
        clear = result[0] == 1;
        // publicDecrypt signs an ABI array. The contract expects a single abi.encode(bool).
        proof = buildDecryptionProof(handles, abi.encode(clear));
    }

    function settle(GhostFleet.Player memory p, bool expected) internal {
        (bool value, bytes memory proof) = reveal(p.validity);
        assertEq(value, expected);
        duel.finalizeFleet(id, p.wallet, p.draftId, value, proof);
    }

    function start() internal {
        join();
        GhostFleet.Player memory a = submit(alice.addr, layout());
        settle(submit(bob.addr, layout()), true);
        settle(a, true);
    }

    function shot(uint8 cell, bool expected) internal {
        address attacker = game().turn;
        vm.prank(attacker);
        duel.fire(id, cell);
        GhostFleet.Game memory g = game();
        (bool hit, bytes memory proof) = reveal(g.result);
        assertEq(hit, expected);
        duel.resolveShot(id, g.shotId, hit, proof);
    }

    function test_placementAndShot() public {
        start();
        assertEq(game().turn, alice.addr);
        shot(63, true);
        assertEq(game().creator.hits, 1);
        assertEq(game().turn, bob.addr);
        shot(3, false);
        assertEq(game().challenger.hits, 0);
        bytes32 board = euint64.unwrap(game().challenger.board);
        assertFalse(_acl.isAllowedForDecryption(board));
        assertFalse(_acl.persistAllowed(board, alice.addr));
        assertEq(
            userDecrypt(board, bob.addr, address(duel), signUserDecrypt(bob.key, address(duel))), 0x8080003000000007
        );
    }

    function test_hcu() public {
        address meterImpl = address(new MeterReader());
        vm.prank(PROXY_OWNER);
        EmptyUUPSProxy(payable(hcuLimitAdd)).upgradeToAndCall(meterImpl, "");
        MeterReader reader = MeterReader(hcuLimitAdd);
        join();
        settle(submit(alice.addr, layout()), true);
        uint256 placement = reader.total();
        emit log_named_uint("submitFleet HCU", placement);
        assertGt(placement, 0);
        settle(submit(bob.addr, layout()), true);
        uint256 beforeShot = reader.total();
        shot(63, true);
        emit log_named_uint("fire HCU", reader.total() - beforeShot);
    }

    function test_inviteAndIndependentRooms() public {
        vm.expectRevert(GhostFleet.Unauthorized.selector);
        duel.joinGame(id);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.Unauthorized.selector);
        duel.joinGame(id);
        join();
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        duel.joinGame(id);
        uint256 other = duel.createGame(address(0));
        vm.prank(alice.addr);
        duel.joinGame(other);
        assertEq(duel.getGame(other).challenger.wallet, alice.addr);
        assertEq(game().challenger.wallet, bob.addr);
        vm.expectRevert(GhostFleet.Unauthorized.selector);
        duel.resign(id);
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        duel.fire(id, 0);
    }

    function test_invalidInputsAndDraftReplay() public {
        join();
        (GhostFleet.Ship[3] memory ships, bytes memory proof) = inputs(alice.addr, layout());
        vm.prank(bob.addr);
        vm.expectRevert();
        duel.submitFleet(id, ships, proof);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.InvalidDraft.selector);
        duel.submitFleet(id, ships, "");
        vm.prank(alice.addr);
        duel.submitFleet(id, ships, proof);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.InvalidDraft.selector);
        duel.submitFleet(id, ships, proof);
        GhostFleet.Player memory p = game().creator;
        assertFalse(_acl.persistAllowed(euint64.unwrap(p.board), alice.addr));
        (, bytes memory validProof) = reveal(p.validity);
        vm.expectRevert(GhostFleet.StaleRequest.selector);
        duel.finalizeFleet(id, alice.addr, p.draftId + 1, true, validProof);
        vm.expectRevert();
        duel.finalizeFleet(id, alice.addr, p.draftId, false, validProof);
        duel.finalizeFleet(id, alice.addr, p.draftId, true, validProof);
        vm.expectRevert(GhostFleet.StaleRequest.selector);
        duel.finalizeFleet(id, alice.addr, p.draftId, true, validProof);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.InvalidDraft.selector);
        duel.submitFleet(id, ships, proof);
    }

    function test_rejectedDraftResets() public {
        join();
        uint8[9] memory bad = layout();
        bad[3] = 1;
        bad[4] = 0;
        settle(submit(alice.addr, bad), false);
        assertEq(euint64.unwrap(game().creator.board), bytes32(0));
        bad = layout();
        bad[0] = 6;
        settle(submit(alice.addr, bad), false);
        bad = layout();
        bad[4] = 7;
        settle(submit(alice.addr, bad), false);
        bad = layout();
        bad[3] = 8;
        settle(submit(alice.addr, bad), false);
        bad = layout();
        bad[7] = 255;
        settle(submit(alice.addr, bad), false);
        bad = layout();
        bad[0] = 255;
        settle(submit(alice.addr, bad), false);
        settle(submit(alice.addr, layout()), true);
    }

    function testFuzz_firstShip(uint8 x, uint8 y, bool vertical) public {
        join();
        x = uint8(bound(x, 0, 8));
        y = uint8(bound(y, 0, 8));
        uint8[9] memory data = layout();
        data[0] = x;
        data[1] = y;
        data[2] = vertical ? 1 : 0;
        GhostFleet.Player memory p = submit(alice.addr, data);
        uint64 expected = 0x8080003000000000;
        bool valid = true;
        for (uint8 i = 0; i < 3; i++) {
            uint8 row = y + (vertical ? i : 0);
            uint8 col = x + (vertical ? 0 : i);
            uint64 tile = uint64(1) << (row * 8 + col);
            if (row >= 8 || col >= 8 || expected & tile != 0) valid = false;
            expected |= tile;
        }
        settle(p, valid);
        if (valid) assertEq(decrypt(euint64.unwrap(p.board)), expected);
    }

    function decryptAsOther(bytes32 board) external returns (uint256) {
        return userDecrypt(board, alice.addr, address(duel), signUserDecrypt(alice.key, address(duel)));
    }

    function test_aclAndShotProofBinding() public {
        start();
        vm.prank(bob.addr);
        vm.expectRevert(GhostFleet.Unauthorized.selector);
        duel.fire(id, 1);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.InvalidCell.selector);
        duel.fire(id, 64);
        vm.prank(alice.addr);
        duel.fire(id, 0);
        GhostFleet.Game memory g = game();
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        duel.fire(id, 1);
        (, bytes memory proof) = reveal(g.result);
        vm.expectRevert(GhostFleet.UnknownGame.selector);
        duel.resolveShot(id + 1, g.shotId, true, proof);
        vm.expectRevert(GhostFleet.StaleRequest.selector);
        duel.resolveShot(id, g.shotId + 1, true, proof);
        vm.expectRevert();
        duel.resolveShot(id, g.shotId, false, proof);
        duel.resolveShot(id, g.shotId, true, proof);
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        duel.resolveShot(id, g.shotId, true, proof);
        vm.prank(bob.addr);
        duel.fire(id, 1);
        uint64 next = game().shotId;
        vm.expectRevert();
        duel.resolveShot(id, next, true, proof);
        (, bytes memory other) = reveal(game().result);
        duel.resolveShot(id, next, true, other);
        assertEq(game().creator.hits, 1);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.InvalidCell.selector);
        duel.fire(id, 0);
        bytes32 enemy = euint64.unwrap(g.challenger.board);
        vm.expectRevert(abi.encodeWithSelector(UserNotAuthorizedForDecrypt.selector, enemy, alice.addr));
        this.decryptAsOther(enemy);
    }

    function win(bool creator) internal {
        start();
        uint8[7] memory targets = [uint8(0), 1, 2, 55, 63, 36, 37];
        for (uint8 i = 0; i < 7; i++) {
            if (!creator) shot(8 + i, false);
            shot(targets[i], true);
            if (creator && i < 6) shot(8 + i, false);
        }
        assertEq(game().winner, creator ? alice.addr : bob.addr);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        duel.resign(id);
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        duel.fire(id, 18);
    }

    function test_creatorWins() public {
        win(true);
    }

    function test_guestWins() public {
        win(false);
    }

    function test_forfeit() public {
        join();
        vm.prank(alice.addr);
        duel.resign(id);
        assertEq(game().winner, bob.addr);
    }

    function test_activeTimeout() public {
        start();
        vm.expectRevert(GhostFleet.TooEarly.selector);
        duel.claimTimeout(id);
        vm.warp(game().deadline);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.Expired.selector);
        duel.fire(id, 1);
        vm.prank(alice.addr);
        vm.expectRevert(GhostFleet.Unauthorized.selector);
        duel.claimTimeout(id);
        vm.prank(bob.addr);
        duel.claimTimeout(id);
        assertEq(game().winner, bob.addr);
    }

    function cancelAtDeadline() internal {
        vm.warp(game().deadline);
        duel.claimTimeout(id);
        assertEq(uint8(game().phase), uint8(GhostFleet.Phase.Cancelled));
        assertEq(game().winner, address(0));
    }

    function test_waitingTimeout() public {
        cancelAtDeadline();
    }

    function test_placementTimeout() public {
        join();
        cancelAtDeadline();
    }

    function test_pendingTimeout() public {
        start();
        vm.prank(alice.addr);
        duel.fire(id, 0);
        GhostFleet.Game memory g = game();
        (, bytes memory proof) = reveal(g.result);
        vm.warp(g.deadline);
        vm.expectRevert(GhostFleet.Expired.selector);
        duel.resolveShot(id, g.shotId, true, proof);
        cancelAtDeadline();
    }
}
