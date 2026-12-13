# Codex Chat Updates

This file continues the work recorded in `codex-chat.md`. It summarizes what was added after Codex stopped and should be used as the handoff for the next agent.

## Where Codex stopped

Codex had already implemented and verified:

- Foundry/FHEVM contract setup.
- The 8x8, three-ship GhostFleet contract.
- Public fleet validation and shot settlement.
- ERC-4337 per-match `MatchWallet` support.
- Sepolia contract deployment.
- React lobby and game routes.
- Fleet placement, battle UI, smart-wallet sessions, and recovery UI.
- 29 Foundry tests.
- 3 game package tests.
- 9 web unit tests.
- Production build and Playwright browser checks.

The remaining live work was:

- Complete a live two-wallet Sepolia match.
- Verify live public decryption and owner recovery.
- Verify live bundler and smart-wallet behavior.
- Deploy the frontend publicly.
- Record a human demo and submit the project.

Codex had also left the following unverified:

- Public hosting.
- A complete live match.
- Live proof settlement.
- Live owner-only fleet recovery and opponent denial.
- Public bundler inclusion.

## Deployed contract at the handoff point

The existing deployment remains:

- Contract: `0x84FB198A643983c333CEcfa12469FB1931a67693`
- Chain: Ethereum Sepolia, chain ID `11155111`
- Creation transaction: `0xe101be34bd2265d7164712526b6d032784063a5f676aad400ca13c3bf2ec59d1`
- Block: `12330618`

This existing contract predates the new reserved smart-wallet join function. It can still be used for public-room smart-wallet joins after the compatibility update below, but reserved smart-wallet invitations require redeployment.

## UX onboarding updates

I added a simplified step-by-step player journey.

### Lobby

Updated:

- `web/app/routes/lobby.tsx`
- `web/app/app.css`

Added:

- A four-card `How to start and play` guide.
- Step 1: Connect wallet.
- Step 2: Create or join.
- Step 3: Hide your fleet.
- Step 4: Fire and win.
- Clearer lobby panel headings:
  - `1 · Start a duel`
  - `2 · Join a duel`
- A four-step in-match lobby explanation.

I installed shadcn Card and Badge components:

- `web/app/components/ui/card.tsx`
- `web/app/components/ui/badge.tsx`

### Landing and rules

Updated:

- `web/app/routes/home.tsx`

The How to play dialog now lists four explicit steps:

1. Connect your wallet.
2. Create or join a match.
3. Hide and submit your fleet.
4. Take turns and hit all seven cells to win.

### In-match next action

Updated:

- `web/app/features/game/components/match.tsx`
- `web/app/features/game/game.css`
- `web/app/routes/game.tsx`
- `web/app/features/game/game.css`

Added a persistent shadcn Card that explains the player's current next action:

- Waiting: share or join the match.
- Placement: place all three ships.
- Fleet validation: verify the fleet proof.
- Shot pending: verify the hit/miss proof.
- Active: select a target or wait for the opponent.
- Terminal: review the result and play again.
- Deadline: resolve or cancel according to the match phase.

This card makes the current contract phase readable without relying on technical status names.

## Smart-wallet updates

I changed the lobby flow so a dedicated per-match smart wallet is the default game account.

### Lobby creation

Updated:

- `web/app/features/lobby/create.tsx`
- `web/app/lib/web3/use-transaction.ts`

Before:

- The user could choose between normal EOA play and Quick Play.
- Direct EOA match creation remained an option.

Now:

- Match creation uses `tx.enable(0n, invited)`.
- The UI shows `Create smart wallet match`.
- The browser wallet remains the smart-wallet owner.
- A per-match account gets a temporary session key for two hours.
- The account setup funds 0.00001 Sepolia ETH for game operations.
- The browser wallet pays network fees and owns refund/revoke actions.

### Match joining

Updated:

- `web/app/features/game/components/match.tsx`

Before:

- Public rooms offered both Quick Play and direct EOA join.
- Reserved-room behavior was not consistently smart-wallet compatible.

Now:

- The join action is `Join with smart wallet`.
- The direct EOA Join match button was removed.
- Smart-wallet setup deploys the account and then calls `joinMatch`.

### Smart-wallet session labels

Updated:

- `web/app/features/wallet/session.tsx`

The dialog now explains:

- A dedicated account is created for the match.
- Moves use a temporary session key.
- The browser wallet remains the owner.
- Proof submissions can settle automatically while the session is active.
- The owner can stop/refund the account.
- Fleet reveal and owner-only actions still require the browser wallet.

Internal component naming still includes `QuickPlay`, but the visible UX now describes the account as a smart wallet.

## Shadcn tooltip

I added the shadcn tooltip component:

- `web/app/components/ui/tooltip.tsx`

Provider added:

- `web/app/providers.tsx`

Tooltips explain:

- The dedicated per-match account.
- Automatic two-hour session moves.
- Browser-wallet ownership.
- Refund and revoke behavior.
- Network fees.

Tooltips are attached to the Create smart wallet match action and the smart-wallet/session action.

## Contract updates

Updated:

- `contracts/src/GhostFleet.sol`
- `contracts/src/MatchWallet.sol`

### Public smart-wallet join

Added a smart-wallet-compatible join path:

- `GhostFleet.joinGameByWallet(id)`
- `MatchWallet.joinMatch()`

Public-room behavior remains compatible with the existing deployed contract:

- `joinMatch` sees `room.invited == address(0)`.
- It calls the existing `joinGame(id)` function.
- The smart-account address becomes the challenger wallet.

### Reserved smart-wallet invitation

For a reserved match:

- `joinMatch` calls `joinGameByWallet(id)`.
- `joinGameByWallet` verifies that the caller has runtime code.
- It calls `MatchWallet.details()`.
- It verifies:
  - Engine equals the GhostFleet contract.
  - Match ID equals the requested game ID.
  - The reserved invitee equals the smart-wallet owner.
- If verification passes, the smart-account address joins the match.

This prevents an owner from joining a room reserved for another address.

### MatchWallet constructor change

The constructor no longer joins the match immediately for `joinId != 0`.

It now:

1. Stores the browser-wallet owner.
2. Stores the engine and match ID.
3. Authorizes the temporary session key.
4. Waits for the owner to call `joinMatch`.

This allows:

- Runtime code to exist before match verification.
- The smart account's owner to be checked.
- Public and reserved join behavior to be validated through `details()`.

## Contract tests

Updated:

- `contracts/test/GhostFleet.t.sol`

The smart-wallet join test now verifies:

- An invited owner can deploy and join through a MatchWallet.
- A public room can be joined by a MatchWallet.
- Session renewal still works.
- Session key moves remain unauthorized.
- Revocation and expiry remain enforced.

Verified contract result:

- 29 tests passed.
- 26 GhostFleet/FHEVM tests passed.
- 3 FHECounter tests passed.

The contract suite was run after the smart-wallet join compatibility change.

## Frontend tests

Added or updated:

- `web/tests/landing.spec.ts`
- Onboarding Playwright assertions.
- Existing duel placement and targeting tests remain compatible.

Verified:

- 9 web unit tests passed.
- 3 game-model tests passed.
- 4 Playwright browser tests passed.
- Production build passed.
- Typecheck passed.
- Responsive landing/lobby/browser checks passed.

Browser suite command:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome bun run test:e2e
```

The Playwright suite passed after the wallet-connection assumption in the tooltip test was corrected.

## ABI updates

Ran:

```bash
bun run abi:sync
```

Generated ABI updates included:

- `packages/chain/src/generated/ghostFleet.ts`
- `packages/chain/src/generated/matchWallet.ts`

The new frontend and package types include the smart-wallet join functions.

## Documentation updates

Updated:

- `contracts/README.md`
- `PROGRESS.md`

Documentation now describes MatchWallet as the default per-match account rather than an optional Quick Play mode.

## Match page simplification

Updated:

- `web/app/features/game/components/match.tsx`
- `web/app/features/game/game.css`
- `web/app/routes/game.tsx`

Removed or consolidated:

- Removed the repeated participant wallet/address row from match pages.
- Removed the separate Next Action Card so the match title and next action are not repeated.
- Added one compact primary action strip below the match title.
- Kept wallet connection inside the primary strip instead of adding a separate proof panel.
- Reduced the waiting-room panel height.
- Removed the Sepolia contract link from in-match navigation.
- Kept smart-wallet details in a compact secondary line.
- Consolidated rejection and recent-shot feedback into single status messages.

The result is a clearer hierarchy:

1. Match number and current turn/result.
2. One clear next action.
3. The board or placement interface.
4. Secondary smart-wallet and transaction controls.

Verified after the match-page changes:

- Typecheck passed.
- 9 web unit tests passed.
- 3 game-model tests passed.
- Production build passed.
- 4 Playwright browser tests passed.

## Live deployment status

Still not live-verified:

- Public frontend hosting.
- Full live Sepolia match.
- Live public proof settlement.
- Live owner-authorized fleet recovery.
- Opponent decryption denial.
- Public bundler inclusion for smart-wallet moves.
- Live reserved smart-wallet invitation join.

The existing deployed GhostFleet contract does not contain `joinGameByWallet`.

For public smart-wallet joins, the existing contract can be used through the compatibility path.

For reserved smart-wallet joins and the fully updated contract API, redeploy:

- `contracts/src/GhostFleet.sol`
- `contracts/src/MatchWallet.sol`

Do not redeploy using mock hosts or mock proof helpers.

Before redeployment, the next agent should have:

- A funded Sepolia deployer keystore.
- RPC_URL configured locally outside Git.
- Two funded Sepolia wallets for a complete match.
- Optional Pimlico bundler availability.
- Vercel hosting credentials if public hosting is requested.

No private key should be added to this repository or to `VITE_*` variables.

## Suggested continuation order

1. Redeploy the updated GhostFleet contract to Sepolia.
2. Sync the new contract address and ABI.
3. Verify the updated contract source on Sourcify/Etherscan.
4. Test public smart-wallet create and join on live Sepolia.
5. Test reserved smart-wallet invitation join.
6. Test encrypted placement, public proof settlement and owner recovery.
7. Complete a live hit/miss/win match with two wallets.
8. Verify the smart-wallet bundler, session expiry and refund paths.
9. Deploy the frontend to public hosting.
10. Record the real-person demo and publish the X thread/article.
11. Submit the official form.

## Modified files in this handoff

Primary implementation files:

- `contracts/src/GhostFleet.sol`
- `contracts/src/MatchWallet.sol`
- `contracts/test/GhostFleet.t.sol`
- `web/app/features/lobby/create.tsx`
- `web/app/features/wallet/session.tsx`
- `web/app/features/game/components/match.tsx`
- `web/app/lib/web3/use-transaction.ts`
- `web/app/providers.tsx`
- `web/app/components/ui/tooltip.tsx`
- `web/app/routes/home.tsx`
- `web/app/routes/lobby.tsx`
- `web/app/app.css`
- `web/app/features/game/game.css`
- `web/tests/landing.spec.ts`
- `packages/chain/src/generated/ghostFleet.ts`
- `packages/chain/src/generated/matchWallet.ts`
- `contracts/README.md`
- `PROGRESS.md`
