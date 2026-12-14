# GhostFleet development log

- Inspected both Git worktrees, starter code, lockfiles and existing Foundry fixes. Baseline `cd contracts && forge build && forge test -vvv` passed 3 counter tests.
- Loaded official Zama skills from upstream c3bc1c5c0a675f9f06afcc37aa7cd03b9134ed73 into ignored local skills. Preserved skills-lock.json.
- No Sepolia deployer, funded wallet pair or RPC configured. No deployment transaction, address or live site yet.

## Contracts and workspace

- Bun 1.4.4 installed workspace dependencies and passed `bun install --frozen-lockfile`. Removed the nested npm lock after verification. Switched the existing router from 8.5.3 SSR to 7.18.7 SPA. `bun run test:game` passed 3 tests.
- `bun run contracts:install` initially failed with “locked commit 6edd293165d6dc1fd29fffaa391b370b1888a70d does not match the configured rev 6edd293”. Disabled recursive installs because all imports resolve from explicit root pins. Soldeer added lock format v2 and sorted one mapping. Clean install succeeded with a lock synchronization warning. Kept the original versions and revisions.
- Verified SDK v3.9.2 guide, wagmi example and declaration files. The testnet preset and Solidity config agree on ACL and KMS.
- `cd contracts && forge test -vv` passed 17 tests including 256 fuzz cases, two winners, deadline boundaries, forged results, private rooms and ACL denial. The pinned mock host measured 2,460,320 HCU for a three-ship submission and 226,032 for fire. These are local estimates only.
- `bun run abi:sync` generates the literal ABI. The deployment sync checks live receipts and code when a broadcast exists.

## Web startup repair

- Reproduced `ENOENT: no such file or directory, open '…/web/app/routes/game.tsx'` with both `bun run dev` and `bun run build`. Removed registrations for the unfinished game and rules modules. Mounted the wallet and query providers, fixed Wagmi argument inference, and configured Vite to scan the current route entries.
- `bun run build` and `bun run typecheck` passed. Browser checks rendered `/` and `/lobby` on the development server and from the static SPA output. React Router future flags and Vite envFile still produce warnings. Match links remain unavailable until the game route is implemented.

## Landing page

- Added a dark default and a saved light mode, original [day and night panoramas](docs/landing-art.md), a rules dialog, and a link to the lobby. Only the theme preference is stored by the landing page.
- The grid reserves space for both bars in one dynamic viewport. Disabled button sizing transitions that briefly caused overflow on resize.
- `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome bun run test:e2e` passed two browser tests, including viewport bounds in both themes, reload persistence, dialog dismissal and lobby navigation. Tested in Chrome with simulated screen sizes. Real mobile devices remain unverified.

## Contract settlement and Sepolia fork

- Fixed an unresolved shot appearing as a miss after resignation or a pending timeout. Ending a match clears abandoned drafts, pending requests, the turn and the deadline. Accepted fleets and verified shot history remain available. After settlement, use events for historical shot IDs.
- Added coverage for concurrent matches, proof binding, distinct boards, expiry, resignation and permissionless settlement. The placement fuzz test now checks all three ships against an independent cell-by-cell reference.
- In `contracts/`, `forge fmt --check`, `forge build --sizes` and `forge test -vvv` passed with 22 GhostFleet tests and 3 counter tests. `forge test --match-test testFuzz_fleetAgainstReference --fuzz-runs 2048 -vv` passed. Foundry reported timestamp and event ordering warnings. `bun run abi:sync` left the public ABI unchanged.
- Simulated `forge script script/DeployGhostFleet.s.sol:DeployGhostFleet` offline with chain 11155111 and against a public Sepolia RPC. Chain 31337 reverted with `Sepolia only` as expected. No broadcast, deployment address or transaction hash.
- `bun run contracts:test:fork` passed on a local Anvil fork of Sepolia block 12330449 using Node 24.15.0 and Zama SDK 3.9.2. Two temporary wallets created and joined a match. The fork accepted nine encrypted inputs and the relayer's proof. Submission used 2,134,697 gas on the fork and left validation pending.
- `bun install --frozen-lockfile`, `bun run typecheck` and targeted Biome checks passed. `bun run lint` still reports 60 errors in unrelated files.
- Next, use a funded testnet keystore to deploy and verify on Sepolia, sync the deployment, then test public proof settlement, owner recovery, opponent denial and a complete match with two funded wallets. The fork cannot verify live decryption.

## Sepolia deployment

- Deployed [GhostFleet](https://sepolia.etherscan.io/address/0x84FB198A643983c333CEcfa12469FB1931a67693) on chain 11155111 with `forge script script/DeployGhostFleet.s.sol:DeployGhostFleet` after simulating from the deployer account. [Transaction](https://sepolia.etherscan.io/tx/0xe101be34bd2265d7164712526b6d032784063a5f676aad400ca13c3bf2ec59d1) succeeded in block 12330618 and used 16,357,084 gas.
- `bun run deployment:sync` verified the receipt and deployed runtime against the local build. `bun run typecheck` passed. Live reads returned 7 hits to win, a 1,800-second turn window and a 3,600-second recovery window.
- Submitted source with `forge verify-contract --verifier sourcify`. The CLI timed out waiting for verification. The [Sourcify API](https://sourcify.dev/server/v2/contract/11155111/0x84FB198A643983c333CEcfa12469FB1931a67693) subsequently confirmed creation and runtime matches. Etherscan forwarding reported `Unable to locate ContractCode`. Etherscan source verification remains unconfirmed.
- No live matches were started during deployment. Next, test two-wallet fleet validation, user decryption permissions, public settlement and match completion.

## Playable frontend

- Connected the lobby and `/game/:id` to the generated Sepolia deployment. Added public and wallet-restricted rooms, copyable links, encrypted placement, proof submission for both players, private board recovery on request, turn and result views, resignation and deadline actions. Match state comes from contract reads, events and confirmed receipts.
- Opened the live lobby in Chrome and confirmed a successful public Sepolia RPC read. Used two isolated browser sessions with temporary wallets on a local Anvil fork to create and join a room, encrypt a fleet using the browser SDK and confirm that the pending validation appeared for both players. No live wallet transactions were sent for frontend testing.
- `bun run typecheck`, `bun run build`, `bun run test:web` (5), `bun run test:game` (3) and `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome bun run test:e2e` (3) passed. The browser regression test uses isolated RPC fixtures for targeting, rejection, pending state, reconnect and defeat. The production bundle contains the deployed address and excludes the deployer key.
- The local lobby is at `http://localhost:5173/lobby`. Public hosting and a complete two-wallet Sepolia game including live decryption remain unverified. Confirm both fleets, try a hit and a miss, verify owner-only recovery, and finish a duel with funded Sepolia wallets.

## Quick play and fleet placement

- Added four original vessel designs with drag previews, tap and keyboard placement, rotation and collision checks. The encrypted fleet still occupies 3, 2 and 2 cells. After authorized recovery the board shows the original occupied cells, though touching ships may appear grouped differently.
- Added an optional per-match ERC-4337 account based on OpenZeppelin Contracts 5.6.1. A single transaction creates the wallet, starts a two-hour session, funds gas with 0.00001 Sepolia ETH and creates or joins a match. A reserved guest joins directly as the invited address. The browser keeps the signer in memory and stores only a public account association for lobby discovery. Refresh clears the key. Stop & refund revokes access and returns unused gas. See [wallet details](contracts/README.md#quick-play-on-sepolia) and [attribution](THIRD_PARTY_NOTICES.md).
- Quick play attempts fleet and shot settlement while the match is open. A manual retry remains available. If both fleet proofs are pending, the smart wallet can settle both atomically. Each shot needs a later proof for its own ciphertext, so firing and resolving remain separate operations.
- On a local Sepolia fork, two browser sessions created and joined a match. A local test bundler submitted a browser-signed operation through EntryPoint v0.8. Both clients observed the encrypted fleet awaiting validation. This test used no live funds and did not exercise the public bundler submission path or live decryption.
- Passed `forge fmt --check`, `forge test -vv` (29), `bun run abi:sync` with no generated diff, `bun run typecheck`, `bun run test:game` (3), `bun run test:web` (9), `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome bun run test:e2e` (4), targeted Biome checks and `bun run build`. Repository-wide lint still has unrelated failures. Foundry reports warnings including the expiry timestamp cast, event ordering and balance check.
- Next, verify live bundler inclusion, delegated owner recovery, opponent denial, proof settlement, gas consumption and refunds through a complete two-wallet Sepolia match. The GhostFleet deployment above is unchanged.

## Simplified onboarding

- Added a four-step `How to start and play` card guide to the lobby: connect, create or join, hide the fleet, fire and win.
- Updated lobby panel headings and descriptions to make the two entry paths explicit.
- Expanded the How to play dialog to a four-step wallet-to-win sequence.
- Added a persistent in-match Next Action card that explains what the player should do in Waiting, Placement, ShotPending, Active and terminal states.
- Added responsive Playwright coverage for the lobby step guide.

## Smart wallet as the default

- New lobby matches now deploy a dedicated ERC-4337 MatchWallet account instead of storing the EOA as the game player.
- Public joins and reserved invitation joins use the MatchWallet join path. Reserved matches verify the account owner against the invitation.
- MatchWallet deployment and join are executed by the owner browser wallet; all subsequent in-match moves can use the temporary two-hour session key.
- Added a shadcn tooltip beside the Create smart wallet match action and the session actions, explaining per-match account setup, gas funding, owner control and refunds.
- The match join action now says Join with smart wallet and no longer offers a direct EOA join button.
- Contract suite passes after the join-flow change: 29 tests.
- Live redeployment is still required because the currently deployed GhostFleet address predates `joinGameByWallet` and the MatchWallet join flow.
- Public-room smart-wallet joins remain compatible with the existing deployment. Reserved invitation joins require redeployment so `joinGameByWallet` is available.

## Match page simplification

- Removed the repeated participant wallet row from active matches.
- Removed the duplicate Next Action card from the match header.
- Replaced it with one compact action strip containing the one clear next instruction.
- Removed the Sepolia contract link from the in-match navigation to reduce first-visit noise.
- Reduced the waiting-room panel height and moved wallet connection into the primary match action strip.
- Kept smart-wallet details and transaction status in compact secondary areas.
- Consolidated rejection and recent-shot feedback into single status messages.
- Verified typecheck, unit tests, production build and 4 Playwright browser tests after the layout changes.

## Handoff review and reserved invitations

- Found a deployer credential in a tracked transcript in the private repository history. Staged removal of both transcripts from Git while retaining local copies with permissions 0600. Added Vercel exclusions. The remote history still requires cleanup and the exposed credential must be retired. No live transaction was signed during the review.
- The handoff's proposed `joinGameByWallet` trusted self-reported ownership and its split setup could leave an unjoined wallet funded. Restored the exact deployed GhostFleet engine and verified its runtime with `cast code` against the rebuilt artifact. Its creation receipt still reports success. Existing game IDs and the Sepolia address above are unchanged.
- Public challengers now deploy and join in one transaction. Reserved rooms bind an OpenZeppelin clone with an immutable owner, engine and host. The guest activates it, authorizes the session and joins in one transaction. Added bytecode validation, support for the two prior account versions, and a direct-wallet path for earlier exact-address reservations. Regenerated both ABIs and wallet creation code via `bun run abi:sync`.
- Ran `forge fmt --check` and `forge test -vv`. All 32 tests passed, including rejected activations, expiry rollback, replay protection, same-owner checks, guest delegation and refunds. The revised `node --experimental-strip-types scripts/test-sepolia-fork.ts` passed on a fork of block 12331945. Creation used 14,596,309 gas, activation used 1,097,539 and the Zama relayer input proof was accepted in a 2,151,078 gas placement.
- A separate Chrome test used the production client, two browser contexts, local test signers and the existing contract on an Anvil fork. The default guest gas limit produced a reverted receipt. After adding 20% headroom over the reserved-seat estimate, both setup receipts succeeded. Both players reached placement with two total approvals. Reloading recovered the guest account and offered session renewal.
- Added the shareable `/rules` guide, fixed the Vite dev server's missing COOP and COEP headers on HTML routes, and verified cross-origin isolation in Chrome. The running app at `http://localhost:5173/lobby` loaded and `/game/4` read its expired status from Sepolia. `bun run check` passed with 12 CSS warnings, 32 Foundry, 3 game and 10 web tests. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome bun run test:e2e` passed all 6 tests.
- Vercel CLI 69.1.0 reported “Temporary deployments aren't available for this attempt. Log in to continue.” The account requires interactive authorization. Public hosting, live public bundler inclusion, live delegated recovery, opponent denial and a complete two-wallet Sepolia game still need verification.

### Live evidence recovered after the handoff

- Read GhostFleet events on Sepolia from deployment block 12330618. Matches 1 and 2 recorded four fleet acceptances, three verified hits and four verified misses. Neither recorded a winner at the time of review. The other two matches had no challenger. See the [accepted fleet](https://sepolia.etherscan.io/tx/0xaea19fa383559e150122ddd6f07a8424b79e9dfbbbc0df0c98953ea9a1ceab90), [verified hit](https://sepolia.etherscan.io/tx/0x6c57f0383ba99556feecb3010ba9c06edd77496512bb2609dc61631b3ed9b2d3) and [verified miss through EntryPoint v0.8](https://sepolia.etherscan.io/tx/0x50e53ab1620e6c8b9778032f9cc5b51829041a2d51ed9a3ec4a26fbefe9d198e). The latter receipt includes a successful ERC-4337 UserOperation. A receipt alone cannot identify the bundler service.
- Used the pinned Zama SDK's `decryptPublicValues` on a historical public fleet-validity handle. It returned true and a nonempty proof. No private decryption or live transaction was attempted. These earlier matches predate the corrected invitation code.
- Vercel device sign-in ended without authentication. The static release archive `web/build/ghostfleet-vercel.zip` contains only the 46 production client files and `vercel.json`. Scanned the current Git index, source additions and deployment files for the exposed key. No match remained in those files. Keep the repository private until credentials are rotated and Git history is cleaned.

### Reusable player wallets

- Added an OpenZeppelin ERC-4337 implementation that creates one deterministic clone per owner and game engine. The first create or join initializes the account and session together. Later matches reuse it. Existing match wallets retain their recovery path.
- Ran `bun run abi:sync`, `forge fmt --check`, `forge test -vv`, `bun run test:web` and `bun run test:e2e`. All 35 contract, 11 web and six Playwright tests passed.
- Ran `node --experimental-strip-types scripts/test-sepolia-fork.ts` at Sepolia block 12332094. The shared implementation used 15,921,970 gas once. Owner transactions used 1,654,774 gas to create and 1,376,210 to join initially, then 263,850 and 289,864 respectively on reuse. The fork accepted an encrypted placement proof at 2,149,109 gas. Validation remained pending. These figures exclude bundler overhead.
- No live deployment or funds spent. New games use direct approvals until a fresh funded deployer is available, the implementation is deployed and verified, and VITE_PLAYER_WALLET_FACTORY is configured. The exposed deployer must be retired. Live session execution, proof settlement and a complete two-player game remain to verify on this version.
- `bun run check` passed including three game tests and the production build. Biome reported 12 CSS warnings. A separate two-browser fork check confirmed one setup transaction per player, recovery after reload and a successful owner-approved second creation with zero additional deposit.

### Match result effects

- Victory confetti and defeat rain start when an open game reaches its confirmed result. Reduced motion keeps the static icons. Added GameFinished refresh alongside receipt invalidation and polling. Ran `bun run typecheck` and `bun run test:e2e` with seven browser tests passing against simulated RPC responses. Live timing remains unverified.
