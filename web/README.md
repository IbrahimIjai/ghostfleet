# GhostFleet web

Use Bun from the repository root. Run `bun install --frozen-lockfile` and `bun run dev`. The chain package supplies the Sepolia address. No deployer key belongs in this workspace.

Use the shadcn CLI from the root for new primitives, for example `bunx shadcn@4.24.1 add --cwd web button`. The existing components are in `app/components/ui`.

Run `bun run build` to produce the static SPA in `web/build/client`. Deploy only those assets and the routing and isolation settings from `web/vercel.json`. Check direct links to `/rules`, `/lobby` and `/game/:id` after deployment.
