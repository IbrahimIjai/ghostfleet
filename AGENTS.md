# GhostFleet — Confidential Battleship on Zama

> Implementation instructions for Codex, Claude Code, Cursor or another coding agent. Prepared 13 December 2026. Treat this as a build specification, not as a claim that any code has already been implemented or tested.

## 1. Mission and deadline

Build an original, playable two-wallet Battleship-inspired game where the smart contract calculates attacks against encrypted fleets. Use Zama FHEVM on Ethereum Sepolia. Deliver a working public website, contract source, frontend source and demonstrable confidentiality. No centralized game server or database is necessary.

**Working title:** GhostFleet — Confidential Naval Warfare.

**Deadline:** 14 December 2026, 23:59 AOE (UTC−12), equivalent to **15 December 2026, 12:59 PM WAT** in Nigeria. Aim to submit several hours earlier.

Official rules and submission:
- https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming
- https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming

Required: functioning Sepolia game, smart contract and frontend code, deployed web demo, three-minute real-person video pitch (no AI-generated voice/video), X thread or article. Read the official rules again before submission, including any originality and licensing requirements. Do not present existing projects as original work.

## 2. Agent operating instructions

- Begin implementation immediately. First inspect the existing workspace and preserve any user work. Use the official Foundry template, not an outdated tutorial.
- Install and read the official Zama skills. Ground every FHE and SDK API in the actual installed version and approved examples. Pin dependencies and commit lockfiles. Do not hallucinate method signatures, host addresses or proof formats.
- Work in small, testable vertical slices: toolchain smoke test → contract → real Sepolia integration → polished UI → submission. Run relevant tests after each change. Report exact errors, not speculative success.
- Maintain `PROGRESS.md` with completed items, commands executed, blockers, next steps, contract address, deployment transactions and URLs. Never mark untested work complete.
- Prioritize security and a complete game over extra screens. If the deadline is threatened, simplify board/fleet sizes, not trust assumptions or validation.
- Never publish private keys, seed phrases, raw fleet layouts, plaintext debug logs or mock credentials. Never deploy mock host contracts to Sepolia. Ask the human to supply a funded test wallet and RPC via local environment or a Foundry keystore; no secrets in committed files or frontend variables.

## 3. Bootstrap — Foundry first

Prerequisites: current Foundry (`forge`, `cast`, `anvil`), Git, Node.js 22+ (check SDK requirements), pnpm; use the template's configured Solidity version, remappings and dependency versions.

For a fresh workspace (adapt paths if a repository already exists):

```bash
git clone https://github.com/zama-ai/fhevm-foundry-template.git ghostfleet
cd ghostfleet
npx skills add zama-ai/skills
forge soldeer install
forge build
forge test -vvv
```

Read the installed `zama-protocol`, `zama-solidity`, and `zama-typescript` skills. If installation fails, read their source at https://github.com/zama-ai/skills .

Authoritative resources:

| Resource | URL |
|---|---|
| Foundry base | https://github.com/zama-ai/fhevm-foundry-template |
| FHE Foundry testing | https://github.com/zama-ai/forge-fhevm |
| Current SDK | https://github.com/zama-ai/sdk |
| React + wagmi example | https://github.com/zama-ai/sdk/tree/main/examples/react-wagmi |
| SDK agent index | https://raw.githubusercontent.com/zama-ai/sdk/main/llms.txt |
| Protocol agent index | https://docs.zama.org/protocol/llms.txt |
| Solidity encrypted inputs | https://docs.zama.org/protocol/solidity-guides/smart-contract/inputs |
| Encrypted operations | https://docs.zama.org/protocol/solidity-guides/smart-contract/operations |
| Public decryption | https://docs.zama.org/protocol/solidity-guides/smart-contract/oracle |
| FHE computation budget | https://docs.zama.org/protocol/solidity-guides/development-guide/hcu |
| Network configuration | https://docs.zama.org/protocol/solidity-guides/smart-contract/configure/contract_addresses |
| Hardhat contingency only | https://github.com/zama-ai/fhevm-hardhat-template |

The Foundry template currently uses Soldeer and forge-fhevm. Its local test system simulates FHE with cleartext tracking and mock signers; it does not prove live-network behavior. Use real SDK interactions on Sepolia. The legacy relayer SDK and the older fhevm-react-template are deprecated: start from current SDK examples, not those projects.

### Reference Battleship repositories (not dependencies)

Inspect these separately, preferably outside the application repository. Verify availability, source, license and commit before reuse. Some references may be outdated or unavailable; skip unavailable projects and continue.

- https://github.com/qiwihui/fhe-battleship — previous FHE implementation; examine encrypted game concepts, not API compatibility.
- https://github.com/BattleZips/BattleZips-Noir — ZK game rules and validation approach.
- https://github.com/BattleZips/BattleZips-Noir-frontend — potential interface reference.
- https://github.com/chainstacklabs/zk-battleship-game-hardhat — alternative contract structure reference; verify its actual proof mechanism.
- https://github.com/mayacoda/react-battleship — optional visual reference only.

Prefer original implementation using the official template. Keep `THIRD_PARTY_NOTICES.md` with links, commit hashes, licenses and what was reused. Do not assume a public repo grants permission to copy. No need to integrate Noir/Circom for this MVP: Zama FHE enables private computation and its encrypted-input/decryption proofs serve different roles from a game-rule ZK circuit.

## 4. MVP scope and game rules

Proposed default: 8×8 board, three ships of lengths 3, 2, 2 (seven occupied cells), horizontal or vertical placement only. Ships cannot overlap or cross edges; touching is allowed. Both players have identical rules. Players choose layouts locally, place their fleets, take alternating shots, and the first to destroy all enemy occupied cells wins. Only hit/miss and win status are revealed. Individual ship-sunk indicators are optional, not part of MVP.

For real testnet HCU/latency or deadline constraints, use a smaller explicitly named `Quick Duel` mode: 4×4 board, two ships of lengths 2, 2. Do not ship both modes unless the main path is reliable. A smaller board still must validate orientation, boundaries and overlap privately. Choose and freeze board parameters before deployment; update contract, UI, docs and tests consistently.

Required flows:
1. Connect a wallet and switch to Sepolia (11155111).
2. Create a match; copy a shareable link `/game/:id`.
3. Second wallet joins; self-join and third-party joining rejected.
4. Both players privately position and submit their fleets; validity checked cryptographically, not just by UI.
5. When both fleets are valid, contract chooses the creator as first player (document deterministic starting rule).
6. Select one unattacked opponent cell, sign transaction, await verified result, and hand turn to opponent.
7. Reveal hit/miss; finish when all enemy cells have been hit. Timeout/forfeit path prevents indefinite waiting by a player.
8. Reload, reconnect, and recover public match state and own fleet via authorized decryption.

Explicitly excluded: tokens, wagering, NFTs, marketplace, paid fees beyond protocol/network fees, AI opponents, 3D engine, leaderboards, cross-chain support, custom backend, commit-reveal migration and separate ZK circuits. Do not add before a full live game works.

## 5. Privacy model and FHE design

### Public vs confidential

| Public | Confidential |
|---|---|
| Game ID, participants, phase, turn, deadlines | Coordinates and orientations of unshot ships |
| Submitted attack coordinates and used-shot bitmaps | Fleet occupancy and intermediate encrypted validation values |
| Verified hit/miss, cumulative hits inferred from history, winner | Raw placement inputs and full board |

Public attacks naturally reveal occupancy of attacked cells; observers may infer positions. Do not claim anonymity, zero metadata leakage or permanent secrecy of all cells. FHE hides unexposed layout while computing results under Zama's protocol trust assumptions. Players could voluntarily disclose their own fleets. No centralized referee learns boards. Do not publish the full fleet even after a game.

### Bitmask representation

Use row-major index `i = y * 8 + x` for the 8×8 mode. Cell `i` maps to `uint64(1) << i`, and bitwise OR combines occupied cells. Use `bigint` in TypeScript (JS number cannot safely hold arbitrary 64-bit masks). On chain store one `euint64` per accepted fleet; use `uint64` public shot masks per attacker. If 4×4 use a narrower encrypted mask where supported and adjust all formulas.

**Do not accept an arbitrary encrypted occupancy bitmask as a valid fleet.** Encrypted input proofs alone are not proof of valid game rules. A malicious client could submit an empty, overpopulated or disconnected board.

### Recommended encrypted placement validation

Input per ship: encrypted `x`, `y` (`externalEuint8`) and encrypted orientation (`externalEbool`), with input proof(s) in the SDK-supported format. Use fixed ship lengths, not user-provided lengths. Contract derives the mask, never trusts a user-supplied mask.

Algorithm sketch (not drop-in Solidity):

```text
horizontalMask(L) = (1 << L) - 1
verticalMask(L)   = OR(1 << (8*k), k=0..L-1)
base = FHE.select(vertical, encrypt(verticalMask(L)), encrypt(horizontalMask(L)))
start = encrypted(y * 8 + x)
mask = encryptedShiftLeft(base, start)
valid = x < 8 AND y < 8 AND
        select(vertical, y <= 8-L, x <= 8-L)
noOverlap = (mask AND accumulatedMask) == 0
accumulatedMask = accumulatedMask OR mask
allValid = allValid AND valid AND noOverlap
```

Use FHE comparisons, selects, bitwise ops, scalar operands wherever supported. Explicitly bound original coordinates before treating a layout as valid: encrypted arithmetic can wrap and encrypted shifts use modulo-width semantics. A malformed coordinate must never yield an accepted layout even if intermediate computation wraps. Avoid branching on encrypted booleans in Solidity. Keep validation result encrypted until final aggregate verification.

For HCU limits, process one fixed-length ship per transaction if necessary, using an ordered draft per player (draft ID, next ship index, encrypted candidate board and accumulated validity). Persist required ciphertexts with contract ACL; do not expose intermediate validity or partial masks. After all ships, make only the aggregate validity handle publicly decryptable. A verified false result resets the draft and allows resubmission; true locks the exact candidate board. If a single-call placement fits actual Sepolia limits, prefer it. Never replace encrypted validation with a trusted frontend check. No shots until both fleets are accepted. A finalized board cannot be replaced.

### Shot processing

`fire(gameId, cell)` validates caller, phase, current turn, cell bounds, deadline and unused shot. Compute a public scalar mask `1 << cell` and encrypted hit as `(encryptedBoard AND scalarMask) != 0`. Use the version-correct FHE functions. Store the pending shot's ID, attacker, cell and encrypted hit handle. Mark the cell used, grant required ACL, make **only the hit result** publicly decryptable. Lock the game in `ShotPending`; no new shots until settlement.

Anyone may fetch a public decryption proof and call `resolveShot(gameId, shotId, hit, proof)`. The contract must verify the proof against the stored handle, exact ABI-encoded cleartext and correct ordering using the installed FHE library (e.g. `FHE.checkSignatures` where supported). Never accept an unverified frontend boolean. Check the match/shot ID and phase before settlement; reject stale, replayed, wrong-handle and duplicate resolutions. Increment public hit count only for a proven hit on a previously unshot cell; once it equals total occupied cells, finish and set winner, otherwise advance turn. Public count is acceptable because every hit is already public. This avoids a second encrypted counter/decryption request and unnecessary latency.

### ACL and proof requirements

- Persist encrypted handles with the installed library's contract access mechanism (normally `FHE.allowThis`). Grant board owner access for their own fleet only, after accepted placement (e.g. `FHE.allow(board, player)`).
- Never authorize an opponent or arbitrary address to decrypt fleet handles. Never make fleet/draft handles publicly decryptable. Ciphertext handles themselves may be publicly visible; plaintext is not.
- Bind input proofs to the correct contract and sending wallet according to SDK/library. Verify encrypted input proof on chain before use.
- The only publicly decryptable values are aggregate placement-validity and pending hit-result booleans. Rejected drafts do not become playable boards.
- Exact handle/cleartext encoding and proof verification must follow pinned SDK docs. No mock proof shortcuts on Sepolia.
- Record per-transaction HCU and test actual Sepolia execution early. If a budget is exceeded, stage placement or reduce board size; do not bypass validation.

## 6. Smart contract plan

Keep contracts in the Foundry template root. Suggested layout (adapt to generated structure):

```text
src/GhostFleet.sol
test/GhostFleet.t.sol
test/GhostFleetFuzz.t.sol
script/DeployGhostFleet.s.sol
web/                   # React app
  src/components/
  src/routes/
  src/lib/game/
  src/lib/zama/
  src/contracts/
.env.example
README.md
PROGRESS.md
THIRD_PARTY_NOTICES.md
```

Use configured Zama network base contract from template. Proposed state: `WaitingForOpponent`, `Placement`, `Active`, `ShotPending`, `Finished`, `Cancelled`. Each player's placement draft has a separate pending-validity status; avoid one player's validation blocking the other's submission.

Suggested functions (adapt exact Solidity types and ABI):

| Function | Behavior |
|---|---|
| `createGame()` | Allocate ID, register creator, join deadline |
| `joinGame(id)` | Register distinct opponent; start placement clock |
| `submitFleet(...)` or `submitShip(...)` | Verify encrypted inputs, derive candidate and aggregate validity |
| `finalizeFleet(id, player, draftId, valid, proof)` | Permissionless proof verification; lock accepted fleet or reset rejected draft |
| `fire(id, cell)` | Validate turn/cell; create pending encrypted hit |
| `resolveShot(id, shotId, hit, proof)` | Verify result, update hit count, advance turn or finish |
| `resign(id)` | Participant concedes, terminal result |
| `claimTimeout(id)` | Resolve join/placement/active inactivity using documented phase-specific rules |
| `getGame(id)` / `getPlayerState(id, player)` | Read public metadata and permitted-to-view handles (ACL controls decryption) |

Events: `GameCreated`, `PlayerJoined`, `FleetValidationPending`, `FleetAccepted`, `FleetRejected`, `ShotPending`, `ShotResolved`, `GameFinished`, `GameCancelled`. Events may include result ciphertext handles as needed, but never plaintext boards. Use unique monotonic IDs/rounds. Avoid unbounded on-chain iteration and external transfers. No admin function should be able to change winner or decrypt fleets.

Timeout policy: join/placement expiry may cancel; active turn expiry allows the waiting opponent to claim victory. During `ShotPending`, either wallet (or another relayer) can settle a verified result. Do not award a victory simply because a third-party decryption service is delayed; after a generous recovery window permit a no-winner cancellation if proof cannot be obtained. Allow timely pending settlements and document exact precedence at deadlines. Example defaults: 30 minutes join/placement/turn, 60 minutes pending recovery. Use short configurable values only in tests; record actual live settings. No funds at stake.

## 7. Foundry testing strategy

Use the template's existing FHECounter tests and `forge-fhevm`'s `FhevmTest` helpers to learn actual encryption/decryption and proof generation signatures. Call parent setup as required. Mock cleartext reads are acceptable only in tests. Use the helper for FHE recorded logs, not raw cheatcodes that consume them. Tests should simulate distinct callers and contract-bound inputs.

```bash
forge fmt --check
forge build
forge test -vvv
forge test --match-contract GhostFleetTest -vvv
```

Minimum cases:
- Create/join, self-join and unauthorized callers; two independent games do not affect each other.
- Valid horizontal/vertical placement, edge placements and exactly seven cells (or mode-specific total).
- Reject overlap, row wrap, off-board ships, x/y >= board size, 255/wraparound, empty/partial fleet, wrong draft or duplicated submission; invalid proofs cannot settle.
- Valid hit and miss, alternating turns, duplicate shot, out-of-bounds shot, shot before placement, wrong-turn caller, second shot while pending.
- Resolve with real mock proof, reject modified cleartext, wrong handle, wrong game/shot ID, stale/duplicate resolution; prevent double hit-count increment.
- Both hit and miss preserve full fleet secrecy; opponent not permitted to decrypt board; owner can decrypt accepted board. Test ACL through supported helpers, not unrestricted mock plaintext inspection alone.
- Complete win for either player, no action after terminal state, resign and timeout/cancel scenarios including pending service failure.
- Fuzz/reference oracle for mask generation and occupancy; use independent plain TypeScript or Solidity reference logic for expected values. Include HCU-sensitive worst-case placements.
- End-to-end real Sepolia smoke test with two funded wallets: encrypt both layouts, validate, fire hit and miss, resolve, reload, confirm opponent ACL denial, finish a match. Log public tx hashes only.

Local unit tests do not establish real network compatibility; report that distinction in README. Never use mock decryption proof generation to interact with Sepolia.

## 8. Frontend implementation

React + TypeScript + Vite (or current SDK example's bundler if faster), Tailwind/shadcn components where convenient, React Router, wagmi + viem, TanStack Query, current `@zama-fhe/sdk` and optionally `@zama-fhe/react-sdk`. Use Node/pnpm for SDK compatibility; use the official example rather than inventing providers. Keep a single SDK instance per network/config and wallet-aware state. Target Vercel static hosting; configure SPA rewrites for deep links. Do not add a server/database.

Routes:
- `/`: concise landing page, explanation, create duel, join by ID, contract/explorer link.
- `/game/:id`: match status, lobby, encrypted placement, battle and results.
- optional `/about`: privacy model/technical explanation if time permits.

UI direction: dark navy and charcoal naval radar, cyan accents, warm orange/red hit markers, subtle grid, clear typography. Two equal boards on desktop, stacked on mobile. Use CSS/SVG ships and restrained motion rather than 3D. A11y: keyboard focus, accessible cell names, non-color-only hit/miss markers, contrast, reduced motion. No copied commercial artwork.

Game UI:
- Wallet connect, wrong-chain prompt, balance/faucet help.
- Create/join with share link; waiting states; copy address or ID.
- Placement grid with rotate, reset and local validation; only after explicit confirmation encrypt placement inputs in browser and submit. Show pending/valid/rejected state and retry. Never send plaintext layouts to analytics or RPC calldata.
- Battle screen: own fleet, own received shots, enemy fog-of-war and public shot history. Disable illegal targets. Show active player, score, deadlines and transaction links. Distinct pending states for wallet approval, tx inclusion, FHE processing, proof retrieval and settlement.
- Win/lose/cancel screen, rematch via new game. Reload should reconstruct state from contract reads/events; own fleet can be restored by authorized user decryption (local draft can remain ephemeral; do not require storing plaintext in localStorage).

SDK integration requirements:
1. Read SDK index and React example. Use supported browser encryption API, proof and handle ordering, contract address, sender and correct Sepolia configuration. Match types to ABI exactly.
2. Use supported public decryption API for placement-validity and shot-hit handles; submit verified proof and ABI cleartext using correct order. Retry boundedly on pending availability, expose manual `Resolve pending result` action to either participant. Never invent proof payload.
3. Use owner-authorized user decryption for own accepted board recovery. Treat signatures as sensitive and isolate cache by chain, wallet and contract. Clear stale state on wallet change. Never prompt opponent to decrypt their own board to settle a shot.
4. Read/poll contract state, reconcile events after receipts, handle refresh and wallet switching. The chain is authoritative, never optimistic guess for hit/miss or winner.
5. Keep env public only: chain ID, deployed contract address, optional public RPC endpoint, optional wallet-connect project ID if needed. No private key in `VITE_*`. Use two independent browser profiles/wallets for testing.

## 9. Differentiation and demonstration

Core narrative: public blockchain games usually expose every fleet coordinate or require ongoing defender cooperation to prove hits. GhostFleet keeps fleets encrypted and computes hits from encrypted state, exposing only the necessary outcome. The defender need not be online to authorize shot decryption; anybody can relay the public proof. This is a meaningful FHE use case, not a claim that confidential Battleship has never existed. Existing FHE and ZK implementations exist; differentiate with original code, robust encrypted fleet validation, permissionless settlement, recovery UX and polished UI.

If core is deployed and tested, consider optional `Sonar` ability: a limited query reveals whether a small predefined region contains any remaining ship cell via encrypted mask operations. It changes privacy leakage and game rules; document and test limits, consumed turn and proof binding. **Do not implement before MVP is complete.** Do not claim it exists if omitted.

Three-minute human video plan:
- 0:00–0:25: problem and privacy model.
- 0:25–0:55: two wallets, create/join, place different fleets.
- 0:55–1:45: demonstrate real transactions, hit and miss, opponent cannot see raw board, show pending → verified settlement.
- 1:45–2:25: demonstrate final winning shot from a prepared match, contract and FHE validation/ACL explanation.
- 2:25–3:00: explorer, live URL, repository and what is original. Avoid editing that misrepresents transaction latency or using AI voice/video.

## 10. Deployment and release

First make a no-mock Foundry deployment script using the template as reference. Test local with forge-fhevm (its deploy-local.sh if needed). For Sepolia follow the template; example command (adjust script selector and env names to actual project):

```bash
cp .env.example .env
# Human supplies testnet RPC and funded deployer credentials locally; never commit.
source .env
forge script script/DeployGhostFleet.s.sol \
  --rpc-url "$RPC_URL" \
  --private-key "$DEPLOYER_PRIVATE_KEY" \
  --broadcast --verify
```

Prefer a Foundry encrypted keystore when practical; add verification provider configuration if needed. Do not include FHE test helpers in production scripts. If explorer verification fails, record error and verify separately; do not hide failure. Confirm chain ID 11155111 and record deployment tx, address and block. Export ABI from build artifacts (e.g. `forge inspect GhostFleet abi` after successful compilation); frontend uses exact deployed ABI and address.

In `web/`, install pinned deps, run typecheck, tests and production build. Deploy to Vercel with web root and correct output directory; set public environment config and deep-link rewrites. Test public URL in clean browser sessions using two real Sepolia wallets. Do not claim deployment until verified.

README must include game rules, architecture diagram, privacy/public-data table, actual tool versions, setup/test/deploy commands, real contract and demo links, limitations, attribution, and exact validation/proof logic. Include screenshots only if from running game. Add `.env.example`, `.gitignore`, appropriate project license and notices. Review repo for secrets before pushing.

## 11. Deadline-driven execution checklist

Timeboxes below are priorities, not estimates of guaranteed completion. Aim for a working thin vertical slice before UI polish. Reserve the final several hours for real network failures, video and submission.

- [ ] Bootstrap Foundry, install skills, official counter build/test, pin versions.
- [ ] Decide board size and fixed rules; implement pure reference mask tests.
- [ ] Implement encrypted placement/ACL/validity proof and test malicious layouts.
- [ ] Implement create/join/fire/resolve/winner/timeout and contract tests.
- [ ] Deploy early to Sepolia; prove actual input encryption and public decryption round-trip. Measure latency and HCU.
- [ ] Build React wallet/lobby/board/settlement UI; reuse verified SDK examples.
- [ ] Run full real match with two wallets and recover after refresh; check opponent decrypt denial.
- [ ] Deploy frontend; verify production build, mobile view, game deep links.
- [ ] Publish source/README/attribution, record actual deployment evidence.
- [ ] Record human-narrated 3-minute demo, publish X thread, submit official form before deadline.

### Definition of done

A stranger with two funded Sepolia wallets can open the live app, create/join a game, privately submit valid fleets, see invalid placements rejected, take alternating shots, obtain proof-verified results without defender authorization, reload mid-match, and reach a correct winner. No fleet plaintext is in calldata/events or accessible to the opposing wallet. The public repository explains which parts are original, has reproducible tests and documents actual limitations. Submission package is complete.

## 12. Immediate first agent action

Inspect workspace. Install official skills and bootstrap Foundry. Run baseline build/tests. Read current FHE input, ACL, HCU and public decryption examples. Then implement the smallest encrypted placement → verified shot contract path and its tests. Do not begin a beautiful landing page until that path works. If dependency/toolchain setup blocks progress, document the error, try a bounded fix, and only then consider the official Hardhat fallback; ask before changing the chosen stack if feasible.
