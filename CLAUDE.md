# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

EnvSwitcher: Chrome MV3 extension to switch between environments (DEV/STAGING/PROD…) of user-configured platforms. WXT + React 19 + TypeScript + Tailwind v4. No backend; everything lives in `chrome.storage.local`.

## Commands

Requires Node ≥ 22 (WXT 0.21): `nvm use` (`.nvmrc` = 24). Package manager: pnpm.

- `pnpm dev` — WXT dev mode (opens a Chrome with the extension, HMR)
- `pnpm build` — production build to `dist/chrome-mv3/` (load unpacked in `chrome://extensions`)
- `pnpm compile` — typecheck (`noUncheckedIndexedAccess` is on)
- `pnpm test` — vitest; single test: `pnpm vitest run -t "detect"`

## Architecture

- `lib/url.ts` — all business logic, pure and unit-tested in `lib/url.test.ts`:
  - `detect()` matches the tab URL against every env base URL by origin + base path (segment-aware); the **longest base path wins**, which is how overlapping platforms (`dev.x.com` vs `dev.x.com/admin`) are resolved.
  - `buildTargetUrl()` swaps only the source env's base URL for the target's, carrying path/query/hash per settings. No source → the target's configured URL.
  - `validatePlatforms()` enforces http(s) only, non-empty names, and unique base (origin + path) across all envs.
- `lib/config.ts` — `DEFAULT_CONFIG` and JSON import/export. `parseConfig()` treats the file as untrusted: whitelists fields, regenerates ids, runs `validatePlatforms()`. Bump `FORMAT_VERSION` and migrate there if `Config` changes shape.
- `lib/storage.ts` — single `local:config` item (`Config` in `lib/types.ts`) via WXT storage; `useConfig()` hook watches it so popup and options stay in sync.
- `entrypoints/popup` — current platform/env (detected) + dashboard of all platforms; open mode same/new/ask (Ctrl/Cmd-click forces new tab).
- `entrypoints/options` — settings save immediately; platforms are edited in a local draft and saved explicitly once valid.

Permissions are deliberately only `storage` + `activeTab` (activeTab exposes the current tab URL when the popup opens). Don't add `tabs` or `host_permissions` without a real need.
