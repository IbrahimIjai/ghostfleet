// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;
import {Script} from "forge-std/Script.sol";
import {GhostFleet} from "../src/GhostFleet.sol";

contract DeployGhostFleet is Script {
    function run() external returns (GhostFleet game) {
        require(block.chainid == 11155111, "Sepolia only");
        vm.startBroadcast();
        game = new GhostFleet();
        vm.stopBroadcast();
    }
}
