pragma solidity ^0.8.27;
import {FhevmTest} from "forge-fhevm/FhevmTest.sol";
import {PackedUserOperation} from "@openzeppelin-accounts/contracts/interfaces/draft-IERC4337.sol";
import {PlayerWallet} from "../src/PlayerWallet.sol";
import {GhostFleet} from "../src/GhostFleet.sol";

contract PlayerWalletTest is FhevmTest {
    GhostFleet game;
    PlayerWallet factory;
    PlayerWallet alice;
    address owner;
    address bob;
    address key;
    uint256 pk;

    function setUp() public override {
        super.setUp();
        game = new GhostFleet();
        factory = new PlayerWallet();
        owner = makeAddr("alice");
        bob = makeAddr("bob");
        (key, pk) = makeAddrAndKey("temporary");
        vm.deal(owner, 1 ether);
        vm.prank(owner);
        alice = PlayerWallet(payable(factory.start{value: 0.00001 ether}(game, key, 0, bob)));
    }

    function test_twoRoomsSameWallet() public {
        assertEq(address(alice), factory.predict(game, owner));
        assertEq(game.getGame(1).invited, factory.predict(game, bob));
        vm.expectRevert(GhostFleet.Unauthorized.selector);
        factory.start(game, key, 1, address(0));
        vm.prank(bob);
        PlayerWallet other = PlayerWallet(payable(factory.start(game, key, 1, address(0))));
        address entry = address(alice.entryPoint());
        vm.startPrank(entry);
        other.play(0, owner);
        alice.play(2, address(0));
        alice.play(0, address(0));
        other.play(3, address(0));
        vm.stopPrank();
        assertEq(game.getGame(1).creator.wallet, address(alice));
        assertEq(game.getGame(2).challenger.wallet, address(alice));
        assertEq(game.getGame(3).creator.wallet, address(alice));
        vm.prank(owner);
        alice.resign(1);
        assertEq(game.getGame(1).winner, address(other));
        assertEq(uint8(game.getGame(2).phase), uint8(GhostFleet.Phase.Placement));
        assertEq(address(alice).balance, 0.00001 ether);
    }

    function test_cannotReplaceWalletOrReinitialize() public {
        vm.prank(owner);
        vm.expectRevert(PlayerWallet.InvalidMatch.selector);
        factory.start(game, key, 0, address(0));
        vm.expectRevert(PlayerWallet.Unauthorized.selector);
        alice.initialize(game, bob, key, 0, address(0));
        vm.expectRevert(PlayerWallet.Unauthorized.selector);
        alice.play(0, address(0));
        vm.prank(owner);
        vm.expectRevert(PlayerWallet.InvalidMatch.selector);
        alice.play(0, owner);
    }

    function test_sessionScopeAndRefund() public {
        address entry = address(alice.entryPoint());
        PackedUserOperation memory op;
        op.sender = address(alice);
        op.callData = abi.encodeCall(alice.play, (0, address(0)));
        bytes32 digest = keccak256(abi.encode(op));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        op.signature = abi.encodePacked(r, s, v);
        vm.startPrank(entry);
        uint256 result = alice.validateUserOp(op, digest, 0);
        assertEq(uint160(result), 0);
        assertEq(uint48(result >> 160), block.timestamp + 2 hours);
        op.callData = abi.encodeCall(alice.resign, (1));
        assertEq(alice.validateUserOp(op, digest, 0), 1);
        vm.expectRevert(PlayerWallet.Unauthorized.selector);
        alice.revoke();
        vm.stopPrank();
        vm.mockCall(entry, abi.encodeWithSignature("balanceOf(address)", address(alice)), abi.encode(0));
        vm.prank(owner);
        alice.revoke();
        assertEq(owner.balance, 1 ether);
        op.callData = abi.encodeCall(alice.play, (0, address(0)));
        vm.prank(entry);
        assertEq(alice.validateUserOp(op, digest, 0), 1);
    }
}
