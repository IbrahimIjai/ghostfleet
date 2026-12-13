// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FhevmTest} from "forge-fhevm/FhevmTest.sol";
import {InputProofHelper} from "forge-fhevm/InputProofHelper.sol";
import {aclAdd, inputVerifierAdd, hcuLimitAdd} from "@fhevm/host-contracts/addresses/FHEVMHostAddresses.sol";
import {FheType} from "@fhevm/host-contracts/contracts/shared/FheType.sol";
import {externalEbool, externalEuint8, ebool, euint64} from "encrypted-types/EncryptedTypes.sol";
import {PackedUserOperation} from "@openzeppelin-accounts/contracts/interfaces/draft-IERC4337.sol";
import {MatchWallet} from "../src/MatchWallet.sol";
import {GhostFleet} from "../src/GhostFleet.sol";

import {HCULimit} from "@fhevm/host-contracts/contracts/HCULimit.sol";
import {EmptyUUPSProxy} from "@fhevm/host-contracts/contracts/emptyProxy/EmptyUUPSProxy.sol";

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

    function testFuzz_fleetAgainstReference(uint8[9] memory data) public {
        join();
        uint64 expected;
        bool valid = true;
        for (uint256 ship = 0; ship < 3; ++ship) {
            uint256 offset = ship * 3;
            data[offset] %= 9;
            data[offset + 1] %= 9;
            data[offset + 2] %= 2;
            bool vertical = data[offset + 2] == 1;
            for (uint8 step = 0; step < (ship == 0 ? 3 : 2); ++step) {
                uint8 row = data[offset + 1] + (vertical ? step : 0);
                uint8 col = data[offset] + (vertical ? 0 : step);
                uint64 tile = uint64(1) << (row * 8 + col);
                if (row >= 8 || col >= 8 || expected & tile != 0) valid = false;
                expected |= tile;
            }
        }
        GhostFleet.Player memory p = submit(alice.addr, data);
        settle(p, valid);
        if (valid) {
            assertEq(
                userDecrypt(
                    euint64.unwrap(p.board), alice.addr, address(duel), signUserDecrypt(alice.key, address(duel))
                ),
                expected
            );
        } else {
            assertEq(euint64.unwrap(game().creator.board), bytes32(0));
            assertFalse(_acl.persistAllowed(euint64.unwrap(p.board), alice.addr));
        }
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
        GhostFleet.Game memory closed = game();
        assertClosed(closed, creator ? alice.addr : bob.addr);
        GhostFleet.Player memory victor = creator ? closed.creator : closed.challenger;
        assertEq(victor.hits, 7);
        assertEq(victor.shots, victor.impacts);
        assertEq(victor.impacts, 0x8080003000000007);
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

    function assertNoPending(GhostFleet.Game memory g) internal pure {
        assertEq(g.shotId, 0);
        assertEq(g.cell, 0);
        assertEq(ebool.unwrap(g.result), bytes32(0));
        assertEq(g.creator.draftId, 0);
        assertEq(g.challenger.draftId, 0);
        assertEq(ebool.unwrap(g.creator.validity), bytes32(0));
        assertEq(ebool.unwrap(g.challenger.validity), bytes32(0));
    }

    function assertClosed(GhostFleet.Game memory g, address winner) internal pure {
        GhostFleet.Phase expected = winner == address(0) ? GhostFleet.Phase.Cancelled : GhostFleet.Phase.Finished;
        assertEq(uint8(g.phase), uint8(expected));
        assertEq(g.winner, winner);
        assertEq(g.turn, address(0));
        assertEq(g.deadline, 0);
        assertNoPending(g);
    }

    function test_pendingResignationPreservesVerifiedHistoryOnly() public {
        start();
        shot(0, true);
        shot(3, false);
        vm.prank(alice.addr);
        duel.fire(id, 63);
        GhostFleet.Game memory pending = game();
        assertEq(pending.creator.shots, uint64(1) << 63 | 1);
        (bool hit, bytes memory proof) = reveal(pending.result);
        vm.prank(bob.addr);
        duel.resign(id);
        GhostFleet.Game memory closed = game();
        assertEq(closed.creator.shots, 1);
        assertEq(closed.creator.impacts, 1);
        assertEq(closed.creator.hits, 1);
        assertEq(closed.challenger.shots, 8);
        assertEq(closed.challenger.impacts, 0);
        assertClosed(closed, alice.addr);
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        duel.resolveShot(id, pending.shotId, hit, proof);
    }

    function test_pendingExpiryPreservesOtherPlayersShots() public {
        start();
        shot(63, true);
        vm.prank(bob.addr);
        duel.fire(id, 63);
        cancelAtDeadline();
        GhostFleet.Game memory closed = game();
        assertEq(closed.challenger.shots, 0);
        assertEq(closed.creator.shots, uint64(1) << 63);
        assertEq(closed.creator.impacts, closed.creator.shots);
        assertClosed(closed, address(0));
    }

    function test_expiredDraftCannotSurviveCancellation() public {
        join();
        GhostFleet.Player memory draft = submit(alice.addr, layout());
        settle(submit(bob.addr, layout()), true);
        (bool valid, bytes memory proof) = reveal(draft.validity);
        vm.warp(game().deadline);
        vm.expectRevert(GhostFleet.Expired.selector);
        duel.finalizeFleet(id, alice.addr, draft.draftId, valid, proof);
        duel.claimTimeout(id);
        GhostFleet.Game memory closed = game();
        assertEq(euint64.unwrap(closed.creator.board), bytes32(0));
        assertFalse(_acl.persistAllowed(euint64.unwrap(draft.board), alice.addr));
        bytes32 accepted = euint64.unwrap(closed.challenger.board);
        assertTrue(_acl.persistAllowed(accepted, bob.addr));
        assertFalse(_acl.persistAllowed(accepted, alice.addr));
        assertClosed(closed, address(0));
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        duel.finalizeFleet(id, alice.addr, draft.draftId, valid, proof);
    }

    function test_resignDuringSimultaneousDrafts() public {
        join();
        submit(alice.addr, layout());
        submit(bob.addr, layout());
        vm.prank(alice.addr);
        duel.resign(id);
        GhostFleet.Game memory closed = game();
        assertEq(euint64.unwrap(closed.creator.board), bytes32(0));
        assertEq(euint64.unwrap(closed.challenger.board), bytes32(0));
        assertClosed(closed, bob.addr);
    }

    function test_permissionlessSettlementImmediatelyBeforeDeadline() public {
        start();
        vm.prank(alice.addr);
        duel.fire(id, 55);
        GhostFleet.Game memory pending = game();
        (bool hit, bytes memory proof) = reveal(pending.result);
        vm.warp(pending.deadline - 1);
        vm.prank(makeAddr("relay"));
        duel.resolveShot(id, pending.shotId, hit, proof);
        GhostFleet.Game memory next = game();
        assertEq(next.turn, bob.addr);
        assertEq(next.deadline, block.timestamp + 30 minutes);
        assertEq(next.creator.impacts, uint64(1) << 55);
        assertNoPending(next);
    }

    function test_sameTargetDifferentFleets() public {
        join();
        settle(submit(alice.addr, layout()), true);
        settle(submit(bob.addr, [uint8(5), 7, 0, 6, 5, 1, 7, 5, 1]), true);
        shot(0, false);
        shot(0, true);
        assertEq(game().creator.impacts, 0);
        assertEq(game().challenger.impacts, 1);
        assertEq(game().turn, alice.addr);
    }

    function test_inputProofRequiresOriginalContractAndHandles() public {
        join();
        GhostFleet another = new GhostFleet();
        vm.prank(alice.addr);
        uint256 other = another.createGame(bob.addr);
        vm.prank(bob.addr);
        another.joinGame(other);
        (GhostFleet.Ship[3] memory ships, bytes memory proof) = inputs(alice.addr, layout());
        vm.prank(alice.addr);
        vm.expectRevert();
        another.submitFleet(other, ships, proof);
        (GhostFleet.Ship[3] memory different,) = inputs(alice.addr, layout());
        ships[2].x = different[2].x;
        vm.prank(alice.addr);
        vm.expectRevert();
        duel.submitFleet(id, ships, proof);
        assertNoPending(game());
    }

    function submitInBothRooms(address user, uint256 other) internal {
        (GhostFleet.Ship[3] memory ships, bytes memory proof) = inputs(user, layout());
        vm.startPrank(user);
        duel.submitFleet(id, ships, proof);
        duel.submitFleet(other, ships, proof);
        vm.stopPrank();
        GhostFleet.Game memory first = game();
        GhostFleet.Game memory second = duel.getGame(other);
        GhostFleet.Player memory a = user == alice.addr ? first.creator : first.challenger;
        GhostFleet.Player memory b = user == alice.addr ? second.creator : second.challenger;
        assertNotEq(ebool.unwrap(a.validity), ebool.unwrap(b.validity));
        (, bytes memory firstProof) = reveal(a.validity);
        vm.expectRevert();
        duel.finalizeFleet(other, user, b.draftId, true, firstProof);
        duel.finalizeFleet(id, user, a.draftId, true, firstProof);
        (, bytes memory secondProof) = reveal(b.validity);
        duel.finalizeFleet(other, user, b.draftId, true, secondProof);
    }

    function test_sameInputsAndTargetInConcurrentRooms() public {
        join();
        vm.prank(alice.addr);
        uint256 other = duel.createGame(bob.addr);
        vm.prank(bob.addr);
        duel.joinGame(other);
        submitInBothRooms(alice.addr, other);
        submitInBothRooms(bob.addr, other);
        vm.startPrank(alice.addr);
        duel.fire(id, 0);
        duel.fire(other, 0);
        vm.stopPrank();
        GhostFleet.Game memory first = game();
        GhostFleet.Game memory second = duel.getGame(other);
        assertNotEq(ebool.unwrap(first.result), ebool.unwrap(second.result));
        (, bytes memory firstProof) = reveal(first.result);
        vm.expectRevert(GhostFleet.StaleRequest.selector);
        duel.resolveShot(other, first.shotId, true, firstProof);
        vm.expectRevert();
        duel.resolveShot(other, second.shotId, true, firstProof);
        duel.resolveShot(id, first.shotId, true, firstProof);
        assertEq(game().creator.hits, 1);
        assertEq(duel.getGame(other).creator.hits, 0);
        (, bytes memory secondProof) = reveal(second.result);
        duel.resolveShot(other, second.shotId, true, secondProof);
        assertEq(duel.getGame(other).creator.hits, 1);
    }

    function test_walletScopeAndOwnerRecovery() public {
        address session = makeAddr("session");
        vm.deal(alice.addr, 1 ether);
        vm.prank(alice.addr);
        MatchWallet wallet = new MatchWallet{value: 0.00001 ether}(duel, 0, address(0), session);
        assertEq(address(wallet).balance, 0.00001 ether);
        address entry = address(wallet.entryPoint());
        id = duel.gameCount();
        join();
        (GhostFleet.Ship[3] memory ships, bytes memory proof) = inputs(address(wallet), layout());
        vm.prank(bob.addr);
        vm.expectRevert(MatchWallet.Unauthorized.selector);
        wallet.submitFleet(ships, proof);
        vm.prank(entry);
        wallet.submitFleet(ships, proof);
        settle(game().creator, true);
        settle(submit(bob.addr, layout()), true);
        bytes32 board = euint64.unwrap(game().creator.board);
        assertTrue(_acl.isHandleDelegatedForUserDecryption(address(wallet), alice.addr, address(duel), board));
        assertFalse(_acl.isHandleDelegatedForUserDecryption(address(wallet), session, address(duel), board));
        assertFalse(_acl.isHandleDelegatedForUserDecryption(address(wallet), bob.addr, address(duel), board));
        vm.prank(entry);
        wallet.fire(0);
        GhostFleet.Game memory g = game();
        (bool hit, bytes memory result) = reveal(g.result);
        vm.prank(entry);
        wallet.resolveShot(g.shotId, hit, result);
        assertEq(game().creator.hits, 1);
        vm.startPrank(session);
        vm.expectRevert(MatchWallet.Unauthorized.selector);
        wallet.resign();
        vm.expectRevert(MatchWallet.Unauthorized.selector);
        wallet.renew(bob.addr);
        vm.expectRevert(MatchWallet.Unauthorized.selector);
        wallet.revoke();
        vm.stopPrank();
        vm.prank(alice.addr);
        wallet.resign();
        assertClosed(game(), bob.addr);
    }

    function test_walletBatchRequiresBothProofs() public {
        vm.prank(alice.addr);
        MatchWallet wallet = new MatchWallet(duel, 0, address(0), makeAddr("session"));
        id = duel.gameCount();
        join();
        (GhostFleet.Ship[3] memory ships, bytes memory proof) = inputs(address(wallet), layout());
        vm.prank(alice.addr);
        wallet.submitFleet(ships, proof);
        GhostFleet.Player memory a = game().creator;
        GhostFleet.Player memory b = submit(bob.addr, layout());
        (, bytes memory first) = reveal(a.validity);
        (, bytes memory second) = reveal(b.validity);
        vm.startPrank(alice.addr);
        vm.expectRevert();
        wallet.finalizeBoth([a.draftId, b.draftId], [true, true], [first, first]);
        assertFalse(game().creator.ready);
        wallet.finalizeBoth([a.draftId, b.draftId], [true, true], [first, second]);
        assertEq(game().turn, address(wallet));
        vm.stopPrank();
    }

    function reserve() private returns (MatchWallet guest) {
        address key = makeAddr("hostSession");
        vm.prank(alice.addr);
        new MatchWallet(duel, 0, bob.addr, key);
        id = duel.gameCount();
        guest = MatchWallet(payable(game().invited));
    }

    function test_reservedWalletOnlyInviteeActivatesOnce() public {
        MatchWallet guest = reserve();
        address key = makeAddr("guestSession");
        vm.prank(alice.addr);
        vm.expectRevert(MatchWallet.Unauthorized.selector);
        guest.acceptInvitation(id, key);
        vm.startPrank(bob.addr);
        vm.expectRevert(GhostFleet.Unauthorized.selector);
        duel.joinGame(id);
        vm.expectRevert(MatchWallet.InvalidMatch.selector);
        guest.acceptInvitation(1, key);
        vm.expectRevert(MatchWallet.InvalidMatch.selector);
        new MatchWallet(duel, id, address(0), key);
        vm.deal(bob.addr, 1 ether);
        guest.acceptInvitation{value: 0.00001 ether}(id, key);
        vm.expectRevert(MatchWallet.InvalidMatch.selector);
        guest.acceptInvitation(id, key);
        vm.stopPrank();
        assertEq(game().challenger.wallet, address(guest));
        (address owner, address engine, uint256 matchId, address signer,) = guest.details();
        assertEq(owner, bob.addr);
        assertEq(engine, address(duel));
        assertEq(matchId, id);
        assertEq(signer, key);
        (GhostFleet.Ship[3] memory ships, bytes memory proof) = inputs(address(guest), layout());
        vm.prank(address(guest.entryPoint()));
        guest.submitFleet(ships, proof);
        settle(game().challenger, true);
        bytes32 board = euint64.unwrap(game().challenger.board);
        assertTrue(_acl.isHandleDelegatedForUserDecryption(address(guest), bob.addr, address(duel), board));
        assertFalse(_acl.isHandleDelegatedForUserDecryption(address(guest), alice.addr, address(duel), board));
        assertFalse(_acl.isHandleDelegatedForUserDecryption(address(guest), key, address(duel), board));
        vm.mockCall(
            address(guest.entryPoint()), abi.encodeWithSignature("balanceOf(address)", address(guest)), abi.encode(0)
        );
        vm.prank(bob.addr);
        guest.revoke();
        assertEq(bob.addr.balance, 1 ether);
    }

    function test_expiredSeatRollsBackFundingAndSession() public {
        MatchWallet guest = reserve();
        vm.warp(game().deadline);
        vm.deal(bob.addr, 1 ether);
        address key = makeAddr("guestSession");
        vm.prank(bob.addr);
        vm.expectRevert(GhostFleet.Expired.selector);
        guest.acceptInvitation{value: 0.00001 ether}(id, key);
        assertEq(bob.addr.balance, 1 ether);
        assertEq(address(guest).balance, 0);
        assertEq(guest.signer(), address(0));
    }

    function test_publicWalletRejectsSameOwnerAndSecondGuest() public {
        address key = makeAddr("session");
        vm.startPrank(alice.addr);
        new MatchWallet(duel, 0, address(0), key);
        id = duel.gameCount();
        vm.expectRevert(MatchWallet.InvalidMatch.selector);
        new MatchWallet(duel, id, address(0), key);
        vm.stopPrank();
        vm.prank(bob.addr);
        new MatchWallet(duel, id, address(0), key);
        vm.expectRevert(GhostFleet.WrongPhase.selector);
        new MatchWallet(duel, id, address(0), key);
    }

    function test_walletJoinRotationExpiryAndRevocation() public {
        address key = makeAddr("session");
        vm.prank(alice.addr);
        id = duel.createGame(address(0));
        vm.prank(bob.addr);
        MatchWallet wallet = new MatchWallet(duel, id, address(0), key);
        assertEq(game().challenger.wallet, address(wallet));
        vm.prank(bob.addr);
        wallet.renew(alice.addr);
        vm.prank(key);
        vm.expectRevert(MatchWallet.Unauthorized.selector);
        wallet.fire(0);
        vm.mockCall(
            address(wallet.entryPoint()), abi.encodeWithSignature("balanceOf(address)", address(wallet)), abi.encode(0)
        );
        vm.prank(bob.addr);
        wallet.revoke();
        vm.prank(alice.addr);
        vm.expectRevert(MatchWallet.Unauthorized.selector);
        wallet.fire(0);
        vm.prank(bob.addr);
        wallet.renew(key);
        vm.warp(block.timestamp + 2 hours);
        vm.prank(key);
        vm.expectRevert(MatchWallet.Unauthorized.selector);
        wallet.claimTimeout();
        vm.prank(bob.addr);
        wallet.claimTimeout();
        assertClosed(game(), address(0));
    }

    function test_EntryPointSessionPolicy() public {
        (address key, uint256 pk) = makeAddrAndKey("temporary");
        vm.deal(alice.addr, 1 ether);
        vm.prank(alice.addr);
        MatchWallet account = new MatchWallet{value: 0.00001 ether}(duel, 0, bob.addr, key);
        address entry = address(account.entryPoint());
        PackedUserOperation memory op;
        op.sender = address(account);
        op.callData = abi.encodeCall(account.fire, (2));
        bytes32 digest = keccak256(abi.encode(op));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        op.signature = abi.encodePacked(r, s, v);
        vm.expectRevert();
        account.validateUserOp(op, digest, 0);
        vm.startPrank(entry);
        uint256 validation = account.validateUserOp(op, digest, 0);
        assertEq(uint160(validation), 0);
        assertEq(uint48(validation >> 160), block.timestamp + 2 hours);
        assertEq(uint160(account.validateUserOp(op, bytes32(0), 0)), 1);
        op.callData = abi.encodeCall(account.resign, ());
        assertEq(account.validateUserOp(op, digest, 0), 1);
        op.callData = abi.encodeCall(account.revoke, ());
        assertEq(account.validateUserOp(op, digest, 0), 1);
        op.callData = abi.encodeCall(account.renew, (key));
        assertEq(account.validateUserOp(op, digest, 0), 1);
        vm.stopPrank();
        vm.mockCall(entry, abi.encodeWithSignature("balanceOf(address)", address(account)), abi.encode(0));
        vm.prank(alice.addr);
        account.revoke();
        assertEq(alice.addr.balance, 1 ether);
        op.callData = abi.encodeCall(account.fire, (2));
        vm.prank(entry);
        assertEq(account.validateUserOp(op, digest, 0), 1);
    }
}
