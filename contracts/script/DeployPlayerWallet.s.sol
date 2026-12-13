pragma solidity ^0.8.27;
import {Script} from "forge-std/Script.sol";
import {PlayerWallet} from "../src/PlayerWallet.sol";

contract DeployPlayerWallet is Script {
    function run() external returns (PlayerWallet implementation) {
        require(block.chainid == 11155111, "Sepolia only");
        vm.startBroadcast();
        implementation = new PlayerWallet();
        vm.stopBroadcast();
    }
}
