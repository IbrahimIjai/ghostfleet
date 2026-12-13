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
