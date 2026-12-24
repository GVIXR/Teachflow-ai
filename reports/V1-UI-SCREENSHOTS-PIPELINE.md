# UI Screenshot Pipeline — Validation Report

**Status:** Local end-to-end capture pipeline implemented and validated. GitHub Actions run not executed because it requires commit/push approval. No commit, staging, push, or merge performed.
**Branch:** `feat/p1c-dashboard-data` · **HEAD:** `cbeb2ae` + working-tree changes.

## 1. Deliverables

- `.github/workflows/ui-screenshots.yml` — workflow with `workflow_dispatch`, `pull_request` (UI paths), and optional `push` to `ui/**` / `ui-screenshots/**`.
- `scripts/seed-demo-data.py` — deterministic isolated SQLite seed: one OpenAI-compatible provider (`credential = none`) and one quiz resource (`Matrix Quiz — Fractions`), theme-driven `uiTheme`.
- `scripts/capture-ui-screenshots.sh` — launches the real Tauri binary under Xvfb at **1366×716**, waits for a render-ready window, captures Light and Dark, crops 260×716 sidebars, and validates.
- `scripts/check-frame.py` — rejects blank/too-small frames.
- `scripts/validate-screenshots.py` — checks dimensions, non-blank content, Light/Dark luminance separation, and writes `validation.json`.
- `scripts/update-readme-screenshots.py` — replaces the managed README block with the commit/run/timestamp and four images.
- `README.md` — added `## Application Screenshots` with the four relative paths and capture metadata.
- Local outputs: `out/ui-screenshots/{dashboard-light,dashboard-dark,sidebar-light,sidebar-dark}.png` and `validation.json`.

## 2. Workflow behavior

- **Triggers:** manual dispatch; PR when UI/source/Tauri/README/screenshot/workflow files change; optional push to UI branches. Unrelated changes do not trigger it.
- **Runner:** Ubuntu 22.04 hosted runner. No paid external service or custom runner.
- **Runtime:** builds the real Tauri app with `npm run tauri build -- --bundles deb` (stable Rust toolchain, Debian bundle only), seeds isolated `XDG_DATA_HOME` data, launches the release binary under `xvfb-run`, waits for a non-blank 1366×716 frame, and captures with `ffmpeg x11grab`.
- **Themes:** separate isolated data directories with `uiTheme = light` / `dark`; no UI click or theme persistence dependency.
- **Shutdown:** app process is killed in a trap after each capture; Xvfb is torn down by `xvfb-run`.
- **Artifact:** `ui-screenshots` uploaded on every successful run, retention 30 days, `if-no-files-found: error`.
- **Publication:** default capture-only. An explicit `workflow_dispatch` input `commit_screenshots` enables a `publish` job that commits the four images and README block to a new branch `ui-screenshots/<run-id>-<attempt>` and pushes it. It never commits to `main` and does not merge.
- **Permissions:** workflow default `contents: read`; only the optional publish job gets `contents: write`. PR/fork runs cannot publish.

## 3. Local validation

Commands run:

```bash
python3 -m py_compile scripts/seed-demo-data.py scripts/check-frame.py \
  scripts/validate-screenshots.py scripts/update-readme-screenshots.py
bash -n scripts/capture-ui-screenshots.sh
TAURI_BIN=src-tauri/target/debug/teachflow-ai \
  bash scripts/capture-ui-screenshots.sh out/ui-screenshots
python3 scripts/validate-screenshots.py out/ui-screenshots local local 1
```

Results:

- Scripts compile and pass shell syntax checks.
- App schema bootstrap succeeded; seeding then app launch succeeded.
- Captures passed validation:
  - Dashboard Light: 1366×716, mean luminance ≈ **228.5**, stddev ≈ 54.5.
  - Dashboard Dark: 1366×716, mean luminance ≈ **32.2**, stddev ≈ 33.1.
  - Sidebar Light: 260×716, mean ≈ **224.7**.
  - Sidebar Dark: 260×716, mean ≈ **30.2**.
- Light/Dark separation is large (≈196 luminance points), and all four files are non-empty and non-blank.
- `validation.json` reports `status: "passed"` with no errors.
- README updater tested on a copy: it replaced the managed block with a commit/run/attempt/generated line and the four relative images; markers intact.
- Repository app suite remains **30 files / 288 passed**; pipeline scripts do not alter application code.
- README image links resolve to `docs/screenshots/*.png`; Prettier is clean for README/report/workflow YAML.

Visual inspection of the actual captures confirmed the dashboard shows the sidebar, active Dashboard state, numbered stat cards (01 providers, 02 resources, 03 active provider), AI Providers panel, recent resource card, quick actions, and getting-started steps in both themes. No loading/error/blank state was observed.

## 4. Known limitations

- **GitHub Actions run not executed.** The pipeline has not been run by GitHub Actions because committing/pushing requires PO approval. The workflow YAML and local scripts are validated, but hosted-runner behavior (package availability, release build time, artifact upload, publish branch push) is not yet proven by a real run.
- **Local build used the debug binary** for the end-to-end capture; the workflow builds the release binary. Release build is established by the project's prior successful `tauri build`, but this pipeline's release capture path has not been exercised locally.
- **No hosted-runner matrix / #17 OS evidence**; this task is screenshot capture only, not the WS4 OS matrix.
- **No live IPC/backend contract test**; the pipeline seeds a standalone SQLite database and launches the app. Backend behavior is unchanged.
- **Publish job untested** because it requires a commit/push-enabled run. It is gated behind an explicit input and never touches `main`.
- **Artifacts expire after 30 days**; README images are the durable review evidence, but they only update when the publish job runs.
- **No OCR/vision assertion in CI.** Validation is pixel-based (dimensions, luminance, variance); human/vision review is still needed for content semantics.
- **Window capture** uses the client window at 1366×716 with no window manager decorations; hosted runner may need the same `xvfb-run`/no-WM approach. If a WM is present, the capture strategy must be revalidated.

## 5. Safety / scope

- No application behavior, routing, storage schema, backend contracts, WS4, or Stage 2 UI logic was modified by this pipeline.
- Demo data is synthetic; provider credential is `none`; no personal data, tokens, API keys, or secrets are seeded.
- The workflow does not auto-commit to `main`, auto-merge, or publish unreviewed changes.
- The only automatic commit is behind `workflow_dispatch` + `commit_screenshots: true`, and only to a new review branch.

## 6. Recommended next step

Request PO approval to commit/push this pipeline to a feature branch (or approved UI branch) and run `workflow_dispatch` once with `commit_screenshots: false` to obtain real GitHub Actions evidence. If the run passes, run again with `commit_screenshots: true` to update README/images on that review branch, then PO reviews and decides whether to merge. Do not merge without separate approval.
