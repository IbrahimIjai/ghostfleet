# GhostFleet

GhostFleet is a two-player naval game on Ethereum Sepolia. Each player places a three-cell ship and two two-cell boats on an 8×8 board. Ships may touch, must stay inside the grid and cannot overlap. The creator fires first. A hit or a miss passes the turn. Seven verified hits win.

The [game contract](https://sepolia.etherscan.io/address/0x84FB198A643983c333CEcfa12469FB1931a67693) is deployed on chain 11155111. See [verification and test status](PROGRESS.md) for the distinction between local tests, fork tests and live results.

## Play locally

Use Bun 1.4.4, Node 24.15.0 and Foundry 1.10.1. The repository pins Solidity 0.8.27 and Zama SDK 3.9.2.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the printed URL in two browser profiles with different funded Sepolia accounts. Create a match in the lobby and share its link. Enter the guest’s address when creating a reserved match. Without a factory address, the app uses direct wallet approvals. With [PlayerWallet enabled](contracts/README.md#persistent-player-wallet), the first match creates one reusable wallet and deposits 0.00001 Sepolia ETH for gas. Later matches reuse that balance. Network fees still apply. Keep the match open so the session can submit proofs. Use **Stop & refund** to revoke access and reclaim the remaining deposit.

## How a shot works

```mermaid
flowchart LR
  Player[Browser wallet] --> Account[PlayerWallet or direct wallet]
  Account --> Engine[GhostFleet on Sepolia]
  Engine --> FHE[Zama encrypted computation]
  FHE --> Proof[Public decryption proof]
  Proof --> Engine
  Engine --> UI[Confirmed score and turn]
```

The Zama SDK encrypts each ship’s starting coordinates and orientation locally. The contract derives an encrypted occupancy mask, checks the original coordinates, bounds and overlaps, and verifies the aggregate validity proof. A shot tests one bit of that mask. The contract verifies the proof for the pending handle and shot ID before changing the score or declaring a winner.

| Public                                               | Kept private                                         |
| ---------------------------------------------------- | ---------------------------------------------------- |
| Wallets, invitations, match IDs and deadlines        | Unsubmitted layouts and session keys                 |
| Attack coordinates, verified hits, misses and winner | Encrypted fleet contents and placement intermediates |

Public shots reveal attacked cells and may allow inferences about other positions. Only the owner can request private recovery through the app. The browser keeps the temporary session key in memory. A reload requires manual play or session renewal.

## Test and deploy

```sh
bun run contracts:install
bun run abi:sync
bun run check
bun run test:e2e
bun run contracts:test:fork
```

For Playwright, install Chromium or point `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` at an installed Chrome binary. The fork test requires Sepolia RPC and Zama relayer access. Its transactions remain local. A fork cannot confirm live public decryption, owner recovery or bundler inclusion.

See the [contract guide](contracts/README.md) for expiry, proof checks, wallet permissions and deployment. The [web guide](web/README.md) covers the static SPA. The frontend uses the generated ABI and deployment metadata. Keep deployer credentials outside the frontend and never publish local chat logs. See [third-party notices](THIRD_PARTY_NOTICES.md).
