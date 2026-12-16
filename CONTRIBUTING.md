# Contributing to TeachFlow AI

TeachFlow AI is an AI workspace for educators — built with Tauri 2, React, TypeScript, and Rust.

---

## Table of Contents

- [Development Setup](#development-setup)
- [Shared Development Workflow](#shared-development-workflow)
- [Branch Strategy](#branch-strategy)
- [Before Starting Work](#before-starting-work)
- [Checkpoint Push Policy](#checkpoint-push-policy)
- [Working with Multiple Developers](#working-with-multiple-developers)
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

`feature/ai-providers` is the **shared development branch**. All active development happens here and must be kept up to date on GitHub so every team member can see the latest state.

### Key principle

> Every meaningful checkpoint must be committed and pushed to `origin/feature/ai-providers` — not just when a full milestone is complete.

This ensures:

- Team members can always pull and continue the work
- Work is not lost if a machine fails or disconnects
- Code review can happen on partial work
- Progress is visible

---

## Branch Strategy

| Branch                 | Purpose                       | Push directly?       |
| ---------------------- | ----------------------------- | -------------------- |
| `main`                 | Production-ready releases     | ❌ PRs only          |
| `feature/ai-providers` | **Shared development branch** | ✅ Yes (checkpoints) |
| `develop`              | Integration staging (future)  | Via PR               |
| `feature/<name>`       | Isolated feature work         | ✅ Yes               |
| `fix/<name>`           | Bug fixes                     | ✅ Yes               |
| `chore/<name>`         | Tooling, deps, docs           | ✅ Yes               |

**Rules:**

- Never commit directly to `main`.
- Branch off from `feature/ai-providers` for new work.
- Never force-push to `feature/ai-providers`.

---

## Before Starting Work

**Always do this before touching any file:**

```bash
# 1. Fetch latest from remote
git fetch origin

# 2. Check your status and what's new on remote
git status
git log --oneline HEAD..origin/feature/ai-providers

# 3. Pull if remote has new commits
git pull origin feature/ai-providers --rebase

# 4. Only then start working
```

If the remote has commits you don't have — **pull first**. Never work on a stale branch.

---

## Checkpoint Push Policy

Push early and often. Do not accumulate all changes into one giant push at the end of a session.

**Push when:**

- A logical unit of work is complete (one component, one Rust module, one fix)
- Tests pass for the completed unit
- You're taking a break or ending a session
- Before switching to a different task

**WIP push (work in progress):**

```bash
git commit -m "wip: device intelligence UI — hardware section done, recommendations pending"
git push origin feature/ai-providers
```

Always note the WIP status so team members know what's complete and what isn't.

**After pushing — verify:**

```bash
git log --oneline origin/feature/ai-providers -3
# Confirm your commit hash appears on remote
```

Never report a push as successful without verifying the commit hash is on `origin`.

---

## Working with Multiple Developers

### Starting a session

```bash
git fetch origin
git log --oneline HEAD..origin/feature/ai-providers
# If there are remote commits: pull
git pull origin feature/ai-providers --rebase
```

### If working on the same files as another developer

Create a task branch off `feature/ai-providers`:

```bash
git checkout feature/ai-providers
git pull origin feature/ai-providers
git checkout -b feature/your-task-name
# ... work, commit, push to your branch ...
git push origin feature/your-task-name
# Open PR against feature/ai-providers
```

### Handling conflicts

```bash
git fetch origin
git rebase origin/feature/ai-providers
# Resolve conflicts carefully — do not discard other developer's changes
# When in doubt, ask the other developer
git push origin feature/your-task-name
```

**Rules:**

- Never force-push to `feature/ai-providers`
- Never overwrite another developer's commits
- Never delete remote branches without agreement from all collaborators
- Resolve conflicts by reading both sides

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

**For isolated feature branches → `feature/ai-providers`:**

1. Branch from latest `feature/ai-providers`:
   ```bash
   git checkout feature/ai-providers && git pull
   git checkout -b feature/my-task
   ```
2. Implement and push checkpoints regularly
3. Run all checks locally (see [Development Setup](#development-setup))
4. Open PR against `feature/ai-providers`
5. Wait for maintainer review — do not merge your own PR

**For `feature/ai-providers` → `main`:**

- Requires explicit maintainer approval
- Full QA and independent code review required
- No self-merge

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
| Phase 8   | Polish, Bahasa Indonesia locale, accessibility        | Planned     |

Feature requests tracked via [GitHub Issues](https://github.com/ranggangga09/Teachflow-ai/issues).

---

## Questions

Open a [GitHub Discussion](https://github.com/ranggangga09/Teachflow-ai/discussions) or reach out to the maintainer via the repository.
