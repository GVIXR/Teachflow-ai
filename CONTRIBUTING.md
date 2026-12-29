# Contributing to TeachFlow AI

TeachFlow AI is an AI workspace for educators — built with Tauri 2, React, TypeScript, and Rust.

---

## Table of Contents

- [Development Setup](#development-setup)
- [Shared Development Workflow](#shared-development-workflow)
- [Areas](#areas)
- [Branch Strategy](#branch-strategy)
- [Before Starting Work](#before-starting-work)
- [Staying Up to Date](#staying-up-to-date)
- [Commit Convention](#commit-convention)
- [Pull Request Process](#pull-request-process)
- [Architecture Decisions](#architecture-decisions)
- [Security Rules](#security-rules)
- [Reporting Bugs](#reporting-bugs)
- [Project Roadmap](#project-roadmap)

---

## Development Setup

**Prerequisites:**

- Rust 1.95+ with Cargo (verify: `rustc --version`)
- Node.js 20+ with npm
- Tauri CLI v2: `npm install -g @tauri-apps/cli@2`
- **Linux:** `sudo apt-get install -y libwebkit2gtk-4.1-dev libsecret-1-dev`
- **macOS:** Xcode Command Line Tools
- **Windows:** Microsoft C++ Build Tools, WebView2

**Clone and install:**

```bash
git clone https://github.com/ranggangga09/Teachflow-ai.git
cd Teachflow-ai
npm install
```

**Run in development:**

```bash
npm run tauri dev
```

Tauri starts the Vite dev server automatically — do not run `npm run dev` separately (causes port conflict on 1420).

**Run tests and checks:**

```bash
# Rust
cd src-tauri
cargo test --locked
cargo clippy --locked -- -D warnings
cargo fmt --check

# Frontend (from project root)
cd ..
npm test
npm run lint
npm run typecheck
npm run build
```

---

## Shared Development Workflow

Several people and AI agents work on this repository at the same time. These rules keep them out of each other's way.

1. **Start from `main`.** Every branch starts from the latest `main`, and every PR targets `main`. Don't stack PRs on top of other open PRs.
2. **Claim the issue first.** Assign it to yourself before you start. An agent that uses someone's account also comments "Claude is working on this" or "Hermes is working on this". If an issue is taken, pick another one.
3. **Show your work early.** Push on the first day and open a draft PR, even if it is unfinished. Large redesigns get an issue before any code.
4. **Keep PRs small, at most two open per person or agent.** Get one merged before starting the next.
5. **Stay in your area.** To change someone else's area, ask its owner first.

---

## Areas

| Area                                                                               | Owner             |
| ---------------------------------------------------------------------------------- | ----------------- |
| `src/app`, `src/components`, `src/styles`, and the other folders in `src/features` | deen-a            |
| `src-tauri`, `src/domain`, `src/lib`, `src/features/workflows`, `.github`          | GVIXR with Claude |
| `src/i18n` (translations), `src/features/resources`, `docs`                        | GVIXR with Hermes |

**`src/i18n/en.ts` is shared.** Add keys only in the section of the feature you are working on, and don't reorder or reformat other sections.

---

## Branch Strategy

| Branch                                    | Purpose                             | Push directly? |
| ----------------------------------------- | ----------------------------------- | -------------- |
| `main`                                    | The one branch everyone starts from | ❌ PRs only    |
| `feature/*`, `fix/*`, `chore/*`, `docs/*` | One task, then deleted after merge  | ✅ Yes         |

- Never commit to `main` directly, and never force-push a branch someone else uses.
- Never delete another person's branch without asking.

---

## Before Starting Work

```bash
git fetch origin
git switch -c feature/issue-<number>-<short-name> origin/main
```

Then look at the open PRs. If one touches the same files, talk to its author first.

---

## Staying Up to Date

Bring `main` into your branch at least once a day, and before asking for a review:

```bash
git fetch origin
git merge origin/main
```

Resolve conflicts by reading both sides. When in doubt, ask the other developer. Commit unfinished work as `wip: ...` and push it before you stop for the day.

---

## Commit Convention

Format: `type: short description` (keep under 72 chars)

| Type       | When to use                         |
| ---------- | ----------------------------------- |
| `feat`     | New feature                         |
| `fix`      | Bug fix                             |
| `chore`    | Tooling, deps, config               |
| `docs`     | Documentation only                  |
| `test`     | Tests only                          |
| `refactor` | Code change without behavior change |
| `style`    | Formatting, design tokens           |
| `wip`      | Work in progress (push checkpoint)  |

Examples:

```
feat: add Anthropic provider adapter
fix: test_provider_connection protocol guard
wip: device page — hardware section complete, model recs pending
docs: update CONTRIBUTING.md for shared development
```

Keep the subject line under 72 characters. Use the body for context if needed.

---

## Pull Request Process

1. Run all checks locally (see [Development Setup](#development-setup)).
2. Open the PR against `main`. Say what changed, which checks you ran, and what you did **not** test.
3. Wait for CI and for a review by someone else. Don't merge your own PR without one.
4. After the merge, everyone brings `main` into their open branches.

---

## Architecture Decisions

### Security (non-negotiable)

- API keys and credentials live **only in the OS keyring** (`keyring` crate). Never in SQLite, localStorage, frontend state, logs, or error messages.
- All outbound HTTP calls go through Rust — the frontend's CSP blocks direct API calls.
- Local software probes (Ollama, LM Studio) use `127.0.0.1` only with `.no_proxy()`.
- Hardware information stays in React state only — never persisted to SQLite or sent to any server.
- No `unsafe` Rust without documented justification.

### Code quality

- All UI text must use `src/i18n/en.ts` — no hardcoded English strings in TSX.
- CSS must use design tokens (`--color-*`, `--space-*`, `--text-*`) — no hardcoded hex values.
- New Tauri commands registered in `src-tauri/src/lib.rs` with TypeScript IPC wrappers in `src/lib/`.
- Tests required for: domain logic, IPC wrappers, Rust database functions.
- Memory values use MiB (integer) internally — no floating-point GB conversions at tier boundaries.

### Dependencies

- Do not add npm or Cargo dependencies without discussion in an issue first.
- Existing stack: Tauri 2, React, TypeScript, rusqlite, reqwest, keyring, sysinfo, tokio.

---

## Security Rules

**Never commit:**

- API keys, tokens, or secrets (`.env`, `.env.local`, `.env.*.local`)
- Private keys (`.pem`, `.key`, `id_rsa`, `id_ed25519`)
- Database files with real user data
- Build artifacts (`dist/`, `src-tauri/target/`)
- Personal configuration files

**Before pushing, scan for accidental secrets:**

```bash
git diff --cached | grep -E "api.key|sk-|Bearer |password|secret" | head -5
```

**If you accidentally commit a secret:**

1. Do NOT push
2. `git reset HEAD~1` to undo the commit
3. Remove the secret from the file
4. Rotate the credential immediately (assume it was exposed)
5. Commit again without the secret

---

## Reporting Bugs

Use [GitHub Issues](https://github.com/ranggangga09/Teachflow-ai/issues) with the `bug` label.

Include:

- **Description** — what went wrong
- **Steps to reproduce** — numbered list
- **Expected behavior**
- **Actual behavior**
- **Environment** — OS, app version if available

Do not include API keys, credentials, or personal data in issue reports.

---

## Project Roadmap

| Phase     | Description                                           | Status      |
| --------- | ----------------------------------------------------- | ----------- |
| Phase 3B  | Secure credential storage                             | ✅ Complete |
| Phase 3C  | AI provider integration                               | ✅ Complete |
| Phase 4   | Design system reboot (Light/Dark/System)              | ✅ Complete |
| Phase 5T1 | Bug stabilization                                     | ✅ Complete |
| Phase 5T2 | Native Anthropic + Ollama adapters                    | ✅ Complete |
| Phase 5T3 | Model catalog + AI Provider Hub redesign              | ✅ Complete |
| Phase 5T4 | Workflow routing + fallback                           | ✅ Complete |
| Phase 5T5 | Device Intelligence                                   | ✅ Complete |
| Phase 6   | Dashboard + live stats                                | Planned     |
| Phase 7   | Workflow expansion (Lesson Planner, Rubric Generator) | Planned     |
| Phase 8   | Polish, Bahasa Indonesia locale, accessibility        | In progress |

Feature requests tracked via [GitHub Issues](https://github.com/ranggangga09/Teachflow-ai/issues).

---

## Questions

Open a [GitHub Discussion](https://github.com/ranggangga09/Teachflow-ai/discussions) or reach out to the maintainer via the repository.
