# TeachFlow AI

**TeachFlow AI is a desktop workspace for teachers to create and manage educational materials with AI-assisted workflows.**

The goal is to bring tools such as quiz generation, lesson planning, worksheets, rubrics, and assessment support into one focused application—while letting teachers choose the AI provider that fits their needs, including cloud and local options.

> **Development status: early development.** The Quiz Generator works from topic to saved, exported quiz. The other teaching tools are planned.

## What is implemented

- **Quiz Generator** — generates a quiz with the AI service you choose; you review it, edit, add or remove questions, then save it.
- **AI services** — cloud providers (OpenAI, Anthropic and OpenAI-compatible) with your own API key, Ollama on this computer, or the Codex and Antigravity apps with your own sign-in.
- **My Resources** — search, filter, sort, open and delete saved materials.
- **Export** — quizzes as PDF, Word or plain text, as a student copy or with the answer key. The PDF export refuses quizzes with symbols it can't show, such as √; Word can.
- **Interface in English or Bahasa Indonesia**, with light and dark themes.
- **This device** — shows your hardware and an estimate of which local AI models it can run.
- **Use from Claude** — an MCP server lets Claude Desktop and Claude Code save quizzes to My Resources.
- **Local storage** — materials and preferences stay in a SQLite database on your computer; API keys go to the operating system's credential store.

## Planned

- Lesson planner, worksheet maker, rubric generator and essay feedback.
- Editing a quiz after it is saved.

Features listed as planned are not available yet. See [the project roadmap and development notes](CLAUDE.md) for more context.

## Technology stack

- [Tauri 2](https://v2.tauri.app/) — desktop runtime and Rust backend
- [Rust](https://www.rust-lang.org/) — application commands, validation, and persistence
- [React 19](https://react.dev/) — user interface
- [TypeScript 6](https://www.typescriptlang.org/) — frontend application code
- [Vite 8](https://vite.dev/) — development server and build tooling
- [SQLite](https://www.sqlite.org/) via `rusqlite` — local application data

## Getting started

### Prerequisites

Install:

- Node.js (LTS recommended)
- npm
- Rust stable and Cargo
- The [Tauri 2 system dependencies](https://v2.tauri.app/start/prerequisites/) for your operating system

### Install dependencies

```sh
npm install
```

### Run the desktop app

```sh
npm run tauri dev
```

### Frontend development

```sh
npm run dev
```

### Build and check

From the repository root:

```sh
npm run lint
npm run typecheck
npm test
npm run format:check
npm run build
```

Run the Rust checks from the Tauri backend directory:

```sh
cd src-tauri
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
```

## Project structure

```text
src/          React + TypeScript frontend
src-tauri/    Tauri application and Rust backend
reports/      Development phase review reports
```

## Project principles

- **Teacher-first workflows:** optimize for completing teaching tasks, not for chatting with an AI.
- **Provider choice:** keep the application independent of a single AI vendor.
- **Local-first data:** keep application data on the user's device where practical.
- **Security by design:** credentials must use secure OS storage; they must not be stored as ordinary application preferences or in the SQLite provider configuration.
- **Honest capability boundaries:** distinguish implemented features from planned work.

## Contributing

The project is under active development. Before making substantial changes, review [CLAUDE.md](CLAUDE.md) for repository conventions, architecture notes, and the current development workflow.

## License

[MIT](LICENSE). By contributing, you agree that your contribution is released under the same license.
