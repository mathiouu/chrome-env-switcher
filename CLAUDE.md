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
- `lib/storage.ts` — WXT storage items: `local:config` (`Config` in `lib/types.ts`), `local:aws` (AWS roles), `local:recent` (popup's recent platforms, not exported); `useConfig()` / `useAws()` watch them so popup and options stay in sync.
- `entrypoints/popup` — current platform/env (detected) + dashboard of all platforms; open mode same/new/ask (Ctrl/Cmd-click forces new tab).
- `entrypoints/options` — settings save immediately; platforms are edited in a local draft and saved explicitly once valid.
- `lib/aws.ts` / `lib/aws-page.ts` — AWS role switching ported from AWS Extend Switch Roles (MIT, credited in file headers and README). Config is its INI format, parsed by its `aesr-config` package, stored apart from `Config` (`local:aws`). `aws.ts` is pure and tested (which roles to offer for the logged-in account, redirect, display name); `aws-page.ts` injects self-contained functions into the current tab (world MAIN) to read the console session and submit the switch. `entrypoints/background.ts` only signs out multi-session tab groups on close and serves the external config API.

Permissions are deliberately only `storage` + `activeTab` (activeTab exposes the current tab URL when the popup opens) + `scripting` (AWS switching, injected into the current tab only while the popup is open: no permanent access to AWS pages), optional `tabGroups` (asked when enabling AWS tab grouping), plus `host_permissions` on github.com / *.githubusercontent.com solely to download the release zip for the one-click update. Don't add `tabs` or other hosts without a real need.

## Updates

`lib/update.ts`: the popup checks the latest GitHub release (cached 1 h). One-click update writes the release zip (`lib/unzip.ts`, native `DecompressionStream`) into the extension's unpacked folder through the File System Access API (handle kept in IndexedDB, chosen once in the options page, checked against the running manifest), then `runtime.reload()`. Local builds are named "EnvSwitcher (DEV)" (`wxt.config.ts`) and never offer updates.

Commits follow conventional commits (`type(scope): subject`); releases: bump `package.json` version, commit `chore(release): X.Y.Z`, push tag `vX.Y.Z` (`.github/workflows/release.yml` builds, zips and writes the changelog).
