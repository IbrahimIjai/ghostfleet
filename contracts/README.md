# GhostFleet contracts

[GhostFleet.sol](src/GhostFleet.sol) runs an 8×8 duel between two wallets. The creator moves first. Hits and misses both pass the turn. Seven verified hits win. The contract has no referee, admin or escrow.

## Build and test

From the repository root with Foundry 1.10.1 and Bun 1.4.4 installed, run

```sh
bun run contracts:install
bun run contracts:build
bun run contracts:test
bun run abi:sync
```

The project pins Solidity 0.8.27, FHEVM Solidity 0.11.1 and [forge-fhevm](https://github.com/zama-ai/forge-fhevm/tree/eba232440117cf17e0f45be7a337b5dd64a50635) through Soldeer. Keep the checked-in remappings and lockfile. The original FHECounter remains a toolchain smoke test.

For deeper local checks, run these commands inside `contracts/`.

```sh
forge fmt --check
forge test --match-contract GhostFleetTest -vvv
forge test --match-test testFuzz_fleetAgainstReference --fuzz-runs 2048
forge test --match-test test_hcu -vv
```

The test harness tracks cleartexts locally and signs simulated proofs. Its HCU measurements come from the pinned mock host. Never use those signers, proofs or host contracts on Sepolia.

### Test encrypted inputs on a Sepolia fork

For an optional network check, install Anvil with Foundry and use Node.js 24.15.0. From the repository root, run

```sh
bun install --frozen-lockfile
bun run contracts:test:fork
```

This command reads Sepolia state from the SDK's public RPC and starts a local Anvil fork. Two temporary wallets deploy, create and join a duel on the fork. The SDK encrypts a synthetic layout locally and requests an input proof from the Sepolia relayer. All signed transactions go to the loopback RPC. No funded account or private key configuration is needed.

The check passes when `submitFleet` accepts the nine encrypted inputs and leaves a pending validation request. The reported gas is a fork measurement. Sepolia's coprocessors do not process fork transactions, so public decryption, fleet acceptance and owner recovery still need live testing.

## Match lifecycle

| Phase | Allowed action before expiry | At or after expiry |
| --- | --- | --- |
| Waiting | A different wallet joins. A nonzero invitee reserves the seat. | Anyone may cancel after 30 minutes. |
| Placement | Both wallets submit independently. Anyone can relay proofs. | Anyone may cancel after 30 minutes from joining. |
| Active | The current player selects an unused cell. | Only the waiting opponent may claim victory after 30 minutes. |
| ShotPending | Anyone can settle the current shot. Both players must wait before firing again. | Anyone may cancel after 60 minutes. No winner is awarded. |
| Finished or Cancelled | No further changes | No further changes |

The deadline is exclusive. Expiry enables `claimTimeout` and blocks other actions. A participant can resign before expiry. Resigning before anyone joins cancels the room. After joining, resignation awards the match to the other player. A rejected fleet can be retried within the original placement window.

### Encrypted fleets

For each ship in length order 3, 2, 2, encrypt `x`, `y` and `vertical` as two unsigned 8-bit integers and one boolean. Use a single SDK input proof for all nine handles bound to the deployed contract and sender. Never send raw coordinates to the contract. The contract bounds both coordinates and the final occupied cell along the selected axis. It shifts a fixed horizontal or vertical pattern to bit `8 * y + x` and rejects intersecting masks. Adjacent ships are allowed.

Only the combined validity bit is published for decryption. Upon verified acceptance, the fleet owner gains decryption access to the exact candidate board. Opponents never receive permission. Rejected or abandoned drafts lose their references in the game state. Historical transactions and ciphertext handles remain public.

### Reading and settling a match

Read `getGame(id)` to recover the current phase, players, deadline, and masks. Each player's `shots` tracks targets on the other board. During `ShotPending` the current attacker's mask includes a reserved cell. Render it as pending until settlement. The `impacts` mask contains verified hits only. The result comes from an encrypted bitwise AND of the defender's board and the public cell mask, followed by comparison with zero.

For `finalizeFleet` or `resolveShot`, pass the current request ID, decoded boolean and public decryption proof. Each result incorporates a unique request number. The contract checks the saved ciphertext handle and `abi.encode(bool)` with `FHE.checkSignatures`. The defender does not sign a shot result.

After settlement, `shotId`, `cell`, and `result` reset. Read `ShotResolved` events for chronological history. A pending shot abandoned by resignation or timeout leaves no hit or miss in the final masks. Its original `ShotPending` event remains public. Terminal games have zero turn and deadline, and accepted fleet access is preserved.

## Sepolia deployment

The deployed GhostFleet contract is [`0x84FB198A643983c333CEcfa12469FB1931a67693`](https://sepolia.etherscan.io/address/0x84FB198A643983c333CEcfa12469FB1931a67693) on chain 11155111. The [creation transaction](https://sepolia.etherscan.io/tx/0xe101be34bd2265d7164712526b6d032784063a5f676aad400ca13c3bf2ec59d1) was mined in block 12330618. [Sourcify](https://repo.sourcify.dev/11155111/0x84FB198A643983c333CEcfa12469FB1931a67693) matched the creation and runtime bytecode. Live two-wallet gameplay still needs testing.

### Reproducing the deployment

Use a public Sepolia RPC or a private endpoint configured locally. The deployment script accepts chain 11155111 only. For a simulation from `contracts/`, run

```sh
test "$(cast chain-id --rpc-url "$RPC_URL")" = 11155111 &&
  forge script script/DeployGhostFleet.s.sol:DeployGhostFleet --rpc-url "$RPC_URL"
```

A simulation does not publish a contract. When ready to deploy, use a funded Foundry keystore with its alias in `DEPLOYER_ACCOUNT` and configure explorer verification locally.

```sh
forge script script/DeployGhostFleet.s.sol:DeployGhostFleet \
  --rpc-url "$RPC_URL" --account "$DEPLOYER_ACCOUNT" --broadcast --verify
```

From the root, run `bun run abi:sync` and `bun run deployment:sync`. The latter checks the Sepolia receipt and deployed runtime bytecode before updating the chain package. Record the actual transaction, block and address in PROGRESS.md. Complete a real two-wallet match and verify owner recovery, opponent denial, and public proof settlement before describing the game as live.

## Attribution

The [Zama Foundry template](https://github.com/zama-ai/fhevm-foundry-template) carries its [BSD-3-Clause-Clear license](LICENSE). GhostFleet uses the original template's local test and build configuration with the repository's Soldeer fixes. See the [Zama protocol documentation](https://docs.zama.org/protocol) and [SDK examples](https://github.com/zama-ai/sdk/tree/v3.9.2/examples) for the underlying APIs.
