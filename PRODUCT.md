# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Teachers and educators who need to prepare classroom materials, quizzes, essays, and teaching ideas faster with AI assistance, often working on modest laptops or offline in school environments.
- **Future secondary scope (deferred):** Plugin authors creating and publishing custom tools to a shared marketplace once the base app is complete.

## Product Purpose

TeachFlow AI is a desktop workspace that reduces teacher prep time through a marketplace plugin-style workflow rather than a generic chat window. The base application focuses on three core responsibilities:

1. **Connect AI engines:** Connect with locally installed AI agents/runtimes and configured cloud AI providers.
2. **Browse & select plugins:** Discover, install, and manage task-specific teaching plugins (e.g., generating essay questions from a `.pdf`, brainstorming lesson ideas, creating presentations).
3. **Run prompt + tools + materials:** Combine the teacher's prompt, uploaded classroom materials (such as `.pdf` files), and selected plugin tool(s) to generate, review, edit, save, and export classroom resources.

Currently, only the **Quiz Generator** plugin is bundled at install; additional plugins and user-created plugin publishing will follow in later phases.

## Positioning

- **Task-built educator plugins, not a blank chatbot:** Each plugin owns a focused classroom workflow (input contract, validation, execution, review/edit, and saved resource output) instead of forcing teachers to engineer prompts from scratch.
- **Local-first & privacy-transparent:** Teachers can run completely locally as a guest on supported hardware—never silently sending classroom materials to cloud APIs—while optional accounts are reserved for future cloud features such as publishing user-created plugins.

## Operating Context

- **Desktop runtime:** Tauri 2 desktop application (`960×560` minimum logical window, restored `1200×680`), offline-capable when local AI agents and hardware requirements are met (`CLAUDE.md`, `src-tauri/tauri.conf.json`).
- **Local AI agent ecosystem:** Supports local LLM runtimes (`Ollama`, `LM Studio` probed in `src-tauri/src/device/software.rs`) and CLI-first local coding/AI agents (`agy`, `Claude Code`, `Codex`) with GUI integration supported via MCP (agent integration details & backend implementation owned by the backend team).
- **Classroom artifacts:** Inputs will include teacher prompts and source files (`.pdf` materials); outputs include saved interactive resources (`My Resources`) and future exports (`.pdf`, `.docx`, `.pptx`).
- **Team split:** Frontend/UI fixes and marketplace/workspace UI live in `src/`; Rust backend capabilities (plugin runtime, file/PDF ingestion, rich export, native provider/agent execution) live in `src-tauri/`.

## Capabilities and Constraints

- **Implemented today:**
  - App shell and navigation (`Dashboard`, `Discover Tools`, `My Resources`, `AI Providers`, `Quiz Generator`, `This Device`, `Settings`).
  - `Quiz Generator` workflow contract (`src/domain/quiz/`) and execution state machine (`src/domain/workflow/`).
  - Cloud (`openai`, `openai-compatible`, `anthropic`) and local (`ollama`) provider execution + connection testing, OS keyring credential storage, SQLite storage for preferences/resources/providers, and CPU/RAM/GPU/local-software detection (`src-tauri/src/commands.rs`).
- **Planned / not yet implemented (backend & future phases):**
  - Marketplace plugin manifest, permission/trust sandboxing, install/uninstall lifecycle, and multi-plugin runner.
  - `.pdf` / document ingestion and `.pdf` / `.docx` / `.pptx` export.
  - CLI/MCP local agent connectors (`agy`, `Claude Code`, `Codex`) and native `gemini` backend protocol.
  - User accounts and cloud publishing for user-created plugins (details intentionally deferred until the base app is solid).
- **Technical & security constraints (`CLAUDE.md`):**
  - Guest/local mode requires no account; accounts apply only to cloud publishing/optional cloud workflows.
  - Strict CSP: no external fonts or scripts, no CSS-in-JS `<style>` injection, all external network calls routed through Rust commands (`src/lib/ipc.ts` is the sole IPC boundary).
  - Secrets stay in OS secure storage via Rust; never store API keys in frontend state, `localStorage`, or SQLite.
  - Treat marketplace plugins, imported files, and AI outputs as untrusted; enforce an explicit trust/permission model before executing third-party plugins.
  - Modest-hardware baseline: avoid heavy background processes or assuming high-VRAM GPUs.

## Brand Commitments

- **Product name:** TeachFlow AI.
- **UI layout reference (user-specified):** Wayground (formerly Quizizz) and Kahoot as base layout references for teacher-facing tool discovery and workflow structure.

## Evidence on Hand

- Product architecture & roadmap: `CLAUDE.md`, `reports/PHASE-3A-REVIEW.md`.
- Baseline UI evaluation: `.impeccable/critique/2026-12-16T05-41-59Z__src.md` (score `15/40`, `36` findings across `src/`).
- Implemented frontend & backend source: `src/`, `src-tauri/src/commands.rs`.
- **Absences not to fabricate:** No external user testimonials, school pilot metrics, live marketplace catalog data, or customer quotes exist yet.

## Product Principles

1. **Ready from the first screen:** Bundled tools (starting with `Quiz Generator`) and local/cloud setup paths must be immediately usable—never hidden behind placeholder dead ends.
2. **Educator language over infrastructure jargon:** Surface classroom intent, clear setup presets, and plain-language hardware verdicts instead of raw URLs, validation codes, or GPU internals.
3. **Explicit user control over privacy & providers:** Make local vs. cloud execution, active models, and permissions unmistakable before any document or prompt leaves the device.
4. **Local guest first, accounts when cloud-bound:** Core local teaching workflows must work offline without sign-in; reserve accounts for publishing user-created plugins and cloud features.
5. **Plugin boundaries by design:** Keep base app concerns (provider/agent connections, marketplace browsing, prompt + material + tool orchestration) cleanly decoupled from individual plugin contracts.

## Accessibility & Inclusion

- Desktop keyboard navigation, accessible form labeling, clear status/error announcements, and legible contrast across light and dark themes at `960×560` minimum viewport.
- Localization-ready architecture (`src/i18n/en.ts` primary; `id` Bahasa Indonesia planned in `src/i18n/catalogs.ts`), with no hardcoded UI strings in components.
