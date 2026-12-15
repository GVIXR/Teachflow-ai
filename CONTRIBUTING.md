# Contributing to TeachFlow AI

Thank you for contributing to TeachFlow AI — an AI workspace for educators.

---

## Development Setup

**Prerequisites:**
- Rust 1.75+ with Cargo
- Node.js 20+ with npm
- Tauri CLI v2: `npm install -g @tauri-apps/cli`
- Linux: `sudo apt-get install -y libwebkit2gtk-4.1-dev libsecret-1-dev`

**Clone and install:**
```bash
git clone https://github.com/ranggangga09/teachflow-ai.git
cd teachflow-ai
npm install
```

**Run in development:**
```bash
npm run tauri dev
```

Tauri starts the Vite dev server automatically — do not run `npm run dev` separately.

---

## Branch Strategy

| Branch | Purpose |
|---|---|
| `main` | Production-ready releases only |
| `develop` | Integration branch (pending) |
| `feature/*` | New features |
| `fix/*` | Bug fixes |
| `chore/*` | Tooling, deps, docs |

**Rules:**
- Never commit directly to `main`.
- Branch off from `feature/ai-providers` (current active branch) or `main` for fixes.
- One logical change per branch.

---

## Commit Convention

Format: `type(scope): short description`

| Type | When to use |
|---|---|
| `feat` | New feature |
| `fix` | Bug fix |
| `chore` | Tooling, deps, config |
| `docs` | Documentation only |
| `test` | Tests only |
| `refactor` | Code change without behavior change |
| `style` | Formatting, design tokens |

Examples:
```
feat: add Anthropic provider adapter
fix: test_provider_connection protocol guard
docs: update CONTRIBUTING.md
```

Keep the subject line under 72 characters. Use the body for context if needed.

---

## Pull Request Process

1. **Branch** from the latest `feature/ai-providers` (or `main` for hotfixes):
   ```bash
   git checkout feature/ai-providers
   git pull origin feature/ai-providers
   git checkout -b feature/your-feature-name
   ```

2. **Implement** your changes following the architecture decisions below.

3. **Run all checks locally before pushing:**
   ```bash
   # Rust
   cd src-tauri
   cargo test --locked
   cargo clippy --locked -- -D warnings
   cargo fmt --check

   # Frontend
   cd ..
   npm test
   npm run lint
   npm run typecheck
   npm run build
   ```

4. **Open a PR** against `feature/ai-providers` (or `main` for hotfixes).

5. **Wait for review** — a maintainer will review and may request changes.

6. **Do not merge your own PR** without maintainer approval.

---

## Architecture Decisions

### Security (non-negotiable)

- API keys and credentials live **only in the OS keyring** (via `keyring` crate). Never in SQLite, localStorage, frontend state, logs, or error messages.
- All outbound HTTP calls go through Rust — the frontend's CSP blocks direct API calls.
- No `unsafe` Rust without documented justification.

### Code quality

- All new UI text must use `src/i18n/en.ts` strings — no hardcoded English in TSX.
- CSS must use design tokens (`--color-*`, `--space-*`, `--text-*`) — no hardcoded hex values.
- New Tauri commands must be registered in `src-tauri/src/lib.rs` and have corresponding TypeScript IPC wrappers in `src/lib/`.
- Tests required for: domain logic, IPC wrappers, Rust database functions.

### Dependencies

- Do not add npm or Cargo dependencies without discussion in an issue first.
- Prefer the existing stack: Tauri 2, React, TypeScript, rusqlite, reqwest, keyring.

---

## Reporting Bugs

Use [GitHub Issues](https://github.com/ranggangga09/teachflow-ai/issues) with the bug label.

Include:
- **Description** — what went wrong
- **Steps to reproduce** — numbered list
- **Expected behavior**
- **Actual behavior**
- **Environment** — OS, app version if available

Do not include API keys, credentials, or personal data in issue reports.

---

## Project Roadmap

Feature requests and enhancements are tracked separately from bugs.
See the project board for planned work (link to be added when available).

Current active phases:
- Phase 3B: Secure credential storage ✅
- Phase 3C: AI provider integration ✅
- Phase 4: Design system reboot ✅
- Phase 5: AI Provider Hub (Anthropic, Ollama, model catalog) — planned
- Phase 6: Device Intelligence — planned
- Phase 7: Dashboard & tool expansion — planned

---

## Questions

Open a [GitHub Discussion](https://github.com/ranggangga09/teachflow-ai/discussions) or reach out to the maintainer.
