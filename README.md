# Comet Sudoku

Comet Sudoku is a pure-frontend, mobile-first, accessible classic 9x9 Sudoku web game designed for 8-15 year olds. It ships with 90 verified logic-solvable puzzles (Easy, Medium, and Hard - 30 levels each), progressive non-leaking hints, local IndexedDB persistence, Light/Dark themes, and zero tracking or third-party dependencies.

## Architecture Overview

- `src/domain/` - Pure TypeScript Sudoku rules, 27-unit geometry, conflict detection, MRV uniqueness solver, 5 ordered human-logic techniques (Full House, Naked Single, Hidden Single, Locked Candidates, Naked Pair), independent proof verifier, hint planner, and progress derivation. Zero DOM, network, storage, clock, or random side effects.
- `src/application/` - Pure command reducer with explicit effect queue, hash router (`/#/`, `/#/levels`, `/#/play/<levelId>`), and async controller with stale-request cancellation.
- `src/adapters/` - Deduplicated same-origin pack loader (8s timeout, narrow schema validation), IndexedDB storage (`comet-sudoku` v1 with optimistic `rev` concurrency and atomic win commits), memory fallback, and theme preference adapter.
- `src/ui/` & `src/copy/en-GB.ts` - Fixed 81-cell ARIA grid, responsive layout calculator, custom 24x24 SVG iconography, Light/Dark CSS token system, and exhaustive British English copy templates.
- `content/` & `tools/content/` - Deterministic puzzle generator, uniqueness & technique grader, duplicate/baseline checker, and manifest compiler producing content-hashed runtime packs.
- `docs/` - Product (`PRD.md`), Technical (`TDD.md`), and UI/UX (`UI-UX.md`, `ui-ux/*.png`) specifications.

## Design Principles

- **Offline-capable per puzzle**: Once a level is loaded, all moves, notes, undo, hints, win checks, and local saves run 100% in-browser with zero network calls.
- **Stable identities & safe expansion**: Levels use permanent IDs (`cs-000001`..); progress and unlocks are derived purely from the active catalog and completion records.
- **Progressive, non-leaking hints**: Hints guide observation first, explain reasoning step by step, and only write to the board when the player explicitly chooses `Fill One` or `Clear It`.
- **Accessible by default**: 44x44px minimum touch targets, 32x32px minimum cells, full keyboard navigation, WCAG 2.2 AA contrast in Light and Dark themes, `prefers-reduced-motion`, and `forced-colors`.

## Setup & Build

Requires Node.js >= 22 (CI uses Node 24 LTS).

```bash
npm install
npm run content:build
npm run build
```

## Testing & Quality Gates

```bash
npm run lint
npm run typecheck
npm run content:check
npm run test:unit
npm run test:content
npm run test:mutation
npm run check:dist
npm run test:e2e
```

## Standalone CLI Usage

- Domain engine CLI:
  ```bash
  npx tsx tools/domain-cli.ts --help
  ```
- Content pipeline CLIs:
  ```bash
  npm run content:generate
  npm run content:check
  npm run content:build
  ```

## Deployment (Cloudflare Workers Static Assets)

- **Production URL**: `https://sudoku.maxithome.com`
- **Cloudflare Config**: Root [wrangler.jsonc](./wrangler.jsonc) binds `sudoku.maxithome.com` as a Cloudflare Custom Domain with `workers_dev: false`, `preview_urls: false`, and static assets served from `./dist`.
- **Security & Caching Headers**: `public/_headers` is copied into `dist/_headers` during `npm run build` and automatically applied by Cloudflare Static Assets (strict CSP + immutable caching for `/assets/*` and `/packs/*`).

### Automatic Deployment via Cloudflare Git Integration

Connect `https://github.com/victorunique/comet-sudoku.git` in the Cloudflare Dashboard (Workers & Pages -> Create -> Workers -> Import a repository):

- **Production branch**: `main`
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`
- **Build output / Assets directory**: `dist` (also configured in `wrangler.jsonc`)
- **Environment variable**: `NODE_VERSION=24`

Every push to `main` automatically builds `dist/` and deploys to `https://sudoku.maxithome.com`.

### Manual Wrangler Commands

```bash
npm run build
npm run check:dist
npx wrangler deploy
npx wrangler rollback
```
