# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Product

TeachFlow AI is a modular desktop workspace that cuts teachers' prep time: guided educational workflows (quiz generator, lesson planner, rubric generator, worksheet maker, essay grader, …), not a chatbot. Modules: Dashboard, Marketplace + Available Plugins (tools are called plugins in the UI), My Resources, AI services and Device Intelligence (both tabs in Settings), Workflow Engine, Settings. Each tool has its own config → validation → execution → review/edit/regenerate → save/export flow. Build reusable foundations first, then a few complete tools, then expand.

Non-negotiable principles:

- **AI-agnostic.** Workflows never call provider-specific APIs directly; keep provider config, model capabilities, auth, request handling, prompt templates, workflow execution and output normalization separate. Don't assume all providers share capabilities. Cloud (OpenAI, Anthropic, Gemini, …) and local (Ollama, LM Studio, …) must be clearly distinguishable to the user.
- **User control & privacy.** The user always knows which provider/model is used, its cost and privacy implications. Never silently switch providers or send user documents to a cloud service.
- **Secrets.** API keys live only in OS secure storage, handled in Rust; never in the frontend, `localStorage` or plaintext config. Never log secrets or user content. Never reuse CLI auth tokens or scrape credentials.
- **Agent CLIs & MCP.** TeachFlow may run the teacher's own, unmodified vendor CLIs headless (OpenAI Codex `codex`, Google Antigravity `agy`); each signs in only through its vendor's own CLI or app. TeachFlow may start that sign-in (`agents/login.rs` runs `codex login`), but discards its output and only learns whether it succeeded. Never read, store or forward their credentials or token files (`~/.codex/auth.json`, the agy keyring, `~/.claude/*`); never edit another app's config (show MCP snippets to copy instead); name vendors in plain text, no logos. Claude is reached **only through TeachFlow's MCP server** (the teacher's Claude Desktop or Claude Code calls TeachFlow), never by launching `claude` headless: Anthropic's terms say third-party developers may not "route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users". Once document import exists, no document goes to an agent unless the teacher confirms that run.
- **Untrusted content.** Treat webview content, AI output, imported files and marketplace workflows as untrusted. No arbitrary code execution; marketplace workflows need an explicit trust/permission model.
- **Modest hardware.** Development machine is modest: avoid heavy dependencies, background processes, memory-hungry designs, and requiring heavy local models.
- **UI**: a serious productivity tool, not a generic AI dashboard: no gratuitous gradients/glassmorphism/animation/card grids. Clear navigation and hierarchy, useful empty/loading/error states, keyboard accessible. Don't make major design decisions without understanding the teacher's workflow.

## Working rules

- **Do without asking:** edit/create/refactor source, fix bugs, add tests and error handling, update docs, run local validation, make routine technical decisions. Execute approved tasks end to end (implement → validate → inspect diff → report); split large tasks into batches and keep going within the approved scope. No long plans or repo-wide re-audits for routine work.
- **Ask first:** installing dependencies, `git push`, merging branches/PRs, destructive git operations or deleting project data, product-vision or major user-facing behavior changes, major architectural dependencies, changes to security boundaries or credential handling. Never bypass approval mechanisms.
- **Git:** never work on `main`. Every branch starts from the latest `main` and every PR targets `main`. Before starting, follow the team rules in `CONTRIBUTING.md`: claim the issue, check open PRs for the same files, at most two open PRs. Each commit is one coherent change; inspect the diff first.
- **Reporting:** concise: what was done, key files, validation results (only what was actually run), blockers, next task. Label things Implemented / Partial / Planned / Not tested. Push back on technically unsound requests with an alternative.
- Stack is fixed: Tauri 2 + Rust (privileged/native work, provider calls) and React 19 + TypeScript 6 + Vite 8 (UI). No extra backend framework or runtime without a clear reason.

## Review handoff

Each major phase produces a review report at `reports/PHASE-<N>-REVIEW.md` using the template in `reports/TEMPLATE.md`. This enables cross-tool review (e.g. ChatGPT reviewing a branch Claude Code implemented).

**Report integrity:**

- Every section in the template is mandatory; mark sections "N/A" only when genuinely inapplicable.
- Test results must be actual command output — never fabricated or paraphrased. If a check was not run, write "Not tested" with the reason.
- Security findings must reference specific `file:line` locations and be labeled: verified, suspected, or not tested.
- Never overwrite or delete a previous phase report.

**Workflow** (extends the git rules above):

1. Implement and validate on the feature branch.
2. Generate the phase report.
3. Present summary + `git status` to user; wait for commit approval.
4. After commit, wait for push approval.
5. After push, provide: repo URL, branch name, base commit, HEAD commit, and a direct link to the report file on the branch.
6. Do not start the next phase until the user confirms the review is complete and approved.

**Handoff deliverables** (provided to user after push):

- Repository: `https://github.com/ranggangga09/teachflow-ai.git`
- Branch: `feature/<name>`
- Report: `reports/PHASE-<N>-REVIEW.md` (on the same branch)
- Base and HEAD commits

## Roadmap

0. Repo hygiene (identity, build, type-check, security baseline, CI, docs, dev tooling): **done**, pending PR review
1. App foundation: shell, navigation, layout, design tokens, UI components, routing, loading/error/empty states, dashboard: **foundation done** (shell, nav, tokens, i18n, state components, placeholder pages)
2. Domain & data: domain models, local persistence + migrations, settings, resource foundations: **in progress**: domain models, workflow engine, Quiz Generator contract and SQLite persistence (preferences, resources) done; no UI uses them yet
3. AI provider infrastructure: abstraction, secure credential storage, model config, normalization, errors: **in progress**: provider configs, keychain credentials, OpenAI/Anthropic/Ollama adapters and the AI services settings (3A); headless Codex/agy runs, cancellable runs and the MCP server (3B, backend only, no UI yet)
4. Workflow engine: definitions, guided config, prompt templates, execution lifecycle, editing/regeneration
5. First tools: a few complete ones
6. Resources & export: PDF, DOCX, PPTX
7. Advanced: marketplace, device intelligence, local AI
8. Production: security review, performance, cross-platform validation, packaging, signing, releases

The order may change on engineering evidence; flag major changes. Docs (`README.md`, `docs/*.md`) must describe what is actually implemented. Write a doc only when it's needed.

## Project state

Tauri 2 desktop app (React 19 + TypeScript + Vite frontend, Rust backend). Sidebar: Dashboard, Marketplace, Available Plugins, My Resources, and Settings pinned at the bottom; a top bar shows the breadcrumb and the light/dark toggle. Pages: Dashboard (start block showing which AI service a new quiz would use, cloud or local; recent resources; your plugins), Marketplace (plugin catalog in `features/marketplace/catalog.ts`: Quiz Generator ready, the rest listed as Planned, with no install action or ratings), Available Plugins (ready plugins only), Quiz Generator (a child of Available Plugins: pick the active provider or an installed agent app → form → run, cancellable → review → save), My Resources (grouped by date: today, yesterday, last 7 / 30 days, older), Settings with tabs General (appearance, defaults, interface language), AI services (providers grouped cloud / on this computer, keys in the OS keychain, connection tests; workflow routing; agent apps Codex/Antigravity; copyable MCP snippets for Claude Code and Claude Desktop) and This device. All Rust commands are in `src-tauri/src/commands.rs`. Every provider or agent run gets a run id (`crypto.randomUUID()`); Cancel, leaving the page or switching the runner calls `cancel_run` (`features/workflows/quizExecutor.ts`). The agent-app and MCP sections moved into Settings, AI services with the new look; their forms and behavior are unchanged.

Frontend layout (dependency direction: `app` → `features` → `components`/`i18n`, never the reverse):

- `src/main.tsx` — mounts `app/App`, imports `styles/tokens.css` + `styles/base.css`
- `src/app/` — composition: `App.tsx` (location state → page map, per-visit `ErrorBoundary`, `NavigationProvider`), `routes.ts` (sidebar groups, `footerRoutes`, `childRoutes` such as Quiz Generator under Available Plugins), `Sidebar.tsx`, `TopBar.tsx`
- `src/features/<module>/` — one folder per product module: `dashboard`, `marketplace` (Marketplace, Available Plugins, plugin catalog), `resources`, `ai-providers` (`AiServicesPanel`, a Settings tab), `device-intelligence` (`DevicePanel`, a Settings tab), `settings`, `workflows` (Quiz Generator). Nav labels and page titles use Title Case; section headings use sentence case
- `src/components/navigation/navigation.tsx` — `RouteId` (derived from `en.nav.items`) and `useNavigation()`: `{ location: { route, section? }, navigate(route, section?) }`. Pages link elsewhere through it (e.g. `navigate("settings", "ai")` opens the AI services tab, `navigate("resources", id)` opens a resource)
- `src/components/layout/` (`AppShell`: sidebar + top bar + scrolling main; `Page`: heading takes focus on mount, optional `aside`) and `src/components/ui/` (`Button` primary/secondary/soft/ghost/danger, `Badge`, `Icon` (the app's own SVG set, 24 px grid, 1.75 stroke; no icon library, no Unicode glyphs as icons), `IconTile` (category tone tile), `Tabs`, `ThemeToggle`/`ThemeSwitch`, `EmptyState`, `LoadingState`, `ErrorState` on top of `StateMessage`): generic, must not import from `app`/`features`
- `src/i18n/` — `en.ts` is the source catalog and `id.ts` its Indonesian translation; `Messages = typeof en`, so `id.ts` must supply every key: add and translate a string in the same change (`catalogs.test.ts` fails on untranslated text). `components/locale/LocaleProvider` loads, switches and saves the interface language, which never changes the language of generated content. Components read strings via `useMessages()`, fill `{placeholders}` with `format()`, and show dates and numbers with `formatDate`/`formatNumber` and `useLocale()`, never the system locale. **No hard-coded UI strings in components.**
- `src/styles/` — `tokens.css` (all colors/spacing/type/radii as CSS custom properties: light is lavender-tinted paper with white surfaces, dark a blue-black desk with charcoal surfaces, one violet accent (`--color-pen*`) for primary actions, selection and the current place, six category tones `--tone-<violet|green|amber|rose|blue|ochre>-<bg|ink>` used only as icon tiles; `system` follows `prefers-color-scheme`, `data-theme` overrides) and `base.css` (selection, scrollbars, focus ring, `.visually-hidden`). Components style with **CSS Modules** (`*.module.css`) using only tokens, never raw colors.
- `src/domain/` — framework-free domain logic (ESLint forbids importing React, Tauri, `app`, `features`, `components`, `i18n`, `lib` here). See "Domain & workflow engine" below.
- `src/lib/ipc.ts` — `callCommand()`: the **only** place that calls `invoke()`; returns `Result<T, AppError>`. `src/lib/storage.ts` — typed preferences/resources repository on top of it; re-validates everything read back.
- `src/hooks`, `src/types`, `docs/` are empty placeholders (`.gitkeep`).

Navigation is plain React state, no router library: add one only when nested/deep-linkable routes are actually needed. System font stack only (external fonts are blocked by CSP and the app must work offline).

## Domain & workflow engine

- **Errors**: one `AppError { code, message, retryable, fieldErrors? }` (`domain/core/errors.ts`). Expected failures are returned as `Result` (`domain/core/result.ts`), not thrown. `message` is developer-facing; the UI localizes by `code`. Field validation yields `FieldError { field, code, params }` codes, never sentences.
- **Rust contract**: commands return `Result<T, CommandError>` (`src-tauri/src/error.rs`), serialized as `{ code, message }`; codes must match `ErrorCode` in `errors.ts` (tests on both sides pin this). Storage failures use `storage_failed`.
- **Untrusted input**: anything from forms, storage, Rust or a model is `unknown` and goes through a validator/parser (`FieldReader` in `domain/core/validation.ts`) that drops unknown fields.
- **Workflow = definition + executor + session.** `WorkflowDefinition` (`domain/workflow/definition.ts`) owns `validateInput` and `parseOutput` (model output is untrusted). A `WorkflowExecutor` produces raw output and must honor its `AbortSignal`; none exists yet (AI providers are Phase 3), so nothing can run a workflow in the app. `createWorkflowSession` (`session.ts`) drives the pure state machine in `execution.ts` (`draft → running → review → accepted`, plus `failed`/`cancelled`, retry/regenerate, edit), ignores late results from superseded attempts, and exposes `subscribe`/`getState` for `useSyncExternalStore`.
- **Quiz Generator** contract: `domain/quiz/` (`QuizInput`: subject, topic, education level + grade within the level's range, 1–50 questions, question types, difficulty, output language, optional learning objectives (≤ 5); `Quiz` output with per-type question shapes). New tools follow the same layout and add a `ResourceContent` entry in `domain/resources.ts`.
- **Providers** (`domain/providers.ts`): `ProviderConfig` has no secret field; `credential` is only `"none" | "stored"`. Cloud base URLs must be https; local ones must be loopback; URLs with embedded credentials are rejected.
- **Persistence**: SQLite via `rusqlite` (`bundled`), owned entirely by Rust (`src-tauri/src/db/`): file `teachflow.sqlite3` in the app data dir, opened in `setup` and held as managed state behind a `Mutex`. The frontend never sees SQL; it calls the typed commands in `commands.rs` through `src/lib/storage.ts`. **Never add `tauri-plugin-sql`.** Always bind parameters (`params![...]`), never format values into SQL. Schema versions use `PRAGMA user_version`: append a migration to `MIGRATIONS` in `db/migrations.rs`, never edit a released one; each runs in a transaction, and a database from a newer app version is refused. Rust checks the envelope (ids, kinds, sizes, required metadata); the domain parsers own the detailed shape and re-validate on load. **No credentials in SQLite**: `save_preferences` rejects secret-looking keys; API keys go to the OS keychain (`keyring` crate, service `com.teachflow.ai`, in `commands.rs`).

## Commands

- `npm run tauri dev` — run the full desktop app (starts Vite via `beforeDevCommand`, then compiles and launches the Rust side)
- `npm run dev` — frontend only in a browser at http://localhost:1420 (`invoke()` calls fail outside Tauri)
- `npm run typecheck` — `tsc --noEmit` for `src/` (tsconfig.json) and for `vite.config.ts` (tsconfig.node.json)
- `npm run build` — `typecheck` + Vite build to `dist/`
- `npm run lint` — ESLint (flat config `eslint.config.js`: `@eslint/js` + `typescript-eslint` recommended + `react-hooks`); not type-aware, to stay fast
- `npm run format` / `npm run format:check` — Prettier with default options (`.prettierrc.json` is `{}`)
- `npm test` — Vitest (`vitest run`), node environment, files `src/**/*.test.{ts,tsx}`; single file: `npx vitest run src/path/file.test.ts`, filter by name: `-t "<name>"`
- `npm run tauri build` — production bundles for all targets
- `src-tauri/target/debug/teachflow-ai --mcp` — the MCP server over stdio, no window (needs a built binary, e.g. from `cargo build`). Debug builds honour `TEACHFLOW_DATA_DIR=<folder>` to use another database; release builds always use the app's own. To try it with Claude Code without touching its config: `claude -p --strict-mcp-config --mcp-config <file.json> ...`
- Real-agent tests (need the CLI installed and signed in; they use the signed-in account's quota): `cargo test -- --ignored canary` (sandbox canaries), `cargo test -- --ignored real_` (quiz runs and cancel); `cargo test -- --ignored detect_installed_agents` prints what discovery finds
- Rust checks: `cargo check` / `cargo clippy` / `cargo test` from `src-tauri/` (run a single test with `cargo test <name>`)

CI (`.github/workflows/ci.yml`) runs the frontend checks on Ubuntu and the Rust checks on Ubuntu, macOS and Windows (Ubuntu only if the repo is private, to avoid paid minutes) for PRs and pushes to `main`/`develop`: `npm run lint`, `npm run format:check`, `npm run build`, `npm test`, plus `cargo fmt --check`, `cargo clippy --locked --all-targets -- -D warnings` and `cargo test --locked` in `src-tauri/`. Keep these green; `--locked` means `Cargo.lock` must be committed whenever Rust deps change. The token is read-only (`permissions: contents: read`).

## Architecture

- **Frontend → backend calls** go through `invoke("<command>", args)` from `@tauri-apps/api/core`. Each command is a `#[tauri::command]` fn in `src-tauri/src/lib.rs` and **must be registered** in `tauri::generate_handler![...]` in `run()`. Argument keys are camelCase on the JS side, mapped to snake_case Rust params.
- `src-tauri/src/main.rs` calls `teachflow_ai_lib::mcp::serve_stdio()` when the first argument is `--mcp`, otherwise `teachflow_ai_lib::run()`; all app setup (plugins, commands, state) lives in `lib.rs`. The lib is named `teachflow_ai_lib` to avoid a bin/lib name clash on Windows.
- **Rust modules** (`src-tauri/src/`): `ai/` provider adapters on one shared `reqwest` client (`ai/http.rs`: no redirects, 10 s connect, 90 s cloud / 300 s local per request); `runs.rs` `RunRegistry` (run id → abort handle; `run_cancellable`, `cancel_run`); `agents/` discovery (saved path override → PATH → known install folders), status, and `agents/run.rs` headless runs: a fresh 0700 temp folder per run (deleted after), prompt preamble forbidding tools, Codex `exec --sandbox read-only --ephemeral --ignore-user-config --output-schema`, agy `--input-format stream-json --output-format stream-json --json-schema --sandbox --settings {toolPermission: strict}`, 300 s cap, output limits, prompts only through stdin, stderr never surfaced, `agents/process.rs` passes only an environment allowlist and kills the whole process tree when a run ends (agy's prompt is visible in the process list: never send it imported documents); `quiz/validate.rs` Rust twin of the TS quiz validators, kept in step by shared fixtures in `src-tauri/tests/fixtures/quiz/` run by both `cargo test` and Vitest (change both sides together); `mcp/` the MCP server (tools `save_quiz`, `list_resources`, `get_resource`; never replaces a resource; same SQLite file as the app); `net.rs` loopback checks; `time.rs` timestamps.
- **Permissions**: Tauri 2 capability system — plugin APIs used from the frontend must be granted in `src-tauri/capabilities/default.json` (currently only `core:default`; no plugins are installed). Adding a plugin means adding the Cargo crate, the npm package, `.plugin(...)` in `lib.rs`, and its permission here.
- Vite dev server port **1420 is fixed** (`strictPort`) because `tauri.conf.json` `devUrl` points to it; HMR uses 1421 when `TAURI_DEV_HOST` is set (mobile dev). Vite ignores `src-tauri/**`.
- **CSP** is set in `tauri.conf.json` (`app.security.csp`). Tauri injects it only into the embedded assets it serves over `tauri://` in builds; in desktop `tauri dev` the webview loads the Vite server directly and **no CSP is enforced** (`devCsp` only applies to the mobile dev proxy). So `tauri dev` can't reveal CSP breakage: test it with `npm run tauri build -- --debug --no-bundle` and run `src-tauri/target/debug/teachflow-ai`. Outbound network from the webview is blocked (`connect-src` is only `'self'` + IPC): call external APIs (e.g. AI providers) from Rust commands, not from the frontend. Widen the CSP deliberately, never by setting it to `null`.
- **No dynamic `<style>` injection** (CSS-in-JS runtimes, libraries that append `<style>` tags): in production builds Tauri adds a nonce to `style-src` whenever the HTML contains `<style>`, and a nonce makes browsers ignore `'unsafe-inline'`, so such styles break in `tauri build` while working in dev. Use plain CSS files / CSS modules. React `style={{...}}` props are fine (set via CSSOM, not subject to CSP).
- The asset protocol is not enabled (no `protocol-asset` Cargo feature, no `assetProtocol` config), so the CSP has no `asset:` source; add both together if local files must be shown in the webview.
- **Window** (`tauri.conf.json` `app.windows[0]`): starts maximized; restored size 1200×680, minimum 960×560 (logical px). Sized for 1366×768 and FHD@150% laptops; design layouts to work at 960×560.
- TypeScript 6 defaults `types` to `[]`: `tsconfig.node.json` opts into `"types": ["node"]`; `src/` gets Vite types via `src/vite-env.d.ts`. Vitest APIs are imported explicitly (`import { describe, it, expect } from "vitest"`), no globals.
- TypeScript is strict with `noUnusedLocals`/`noUnusedParameters`, so unused code fails `npm run build`.
