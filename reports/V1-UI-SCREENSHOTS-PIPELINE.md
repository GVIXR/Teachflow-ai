# UI Screenshot Pipeline — Validation Report

**Status:** Pipeline mechanics validated by GitHub Actions run `51504574496` (success), but the run checked out a pipeline-only branch (`efbf837`) and therefore captured the base UI, not the uncommitted Stage 2 UI changes. No publish mode, merge, or push to `main`.**
**Branch:** `feat/ui-screenshots-pipeline` · **Run head:** `efbf837` · **PR:** #24.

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

Visual inspection of the actual local captures confirmed the dashboard shows the sidebar, active Dashboard state, numbered stat cards (01 providers, 02 resources, 03 active provider), AI Providers panel, recent resource card, quick actions, and getting-started steps in both themes. No loading/error/blank state was observed.

### 3.1 GitHub Actions evidence

- PR #24: https://github.com/GVIXR/Teachflow-ai/pull/24
- Successful run: https://github.com/GVIXR/Teachflow-ai/actions/runs/51504574496 (`pull_request`, head `efbf837`, 7m10s, `capture` pass, `publish` skipped).
- Artifact `ui-screenshots` downloaded and validated: dimensions 1366×716 dashboards / 260×716 sidebars; `validation.json` status `passed`. SHA-256:
  - dashboard-light: `0ae079865b1a4e74dc5a5d1da9dc3e5fc69a63833d5e5d88b5edc1ce4149ecf1`
  - dashboard-dark: `92d4976270558d44197eaba933763d679771be7e610982a36e7f947316285f3a`
  - sidebar-light: `f3b43577038a07c594df6af2fd9ca090147e4872f8b2a82565a6ebc516841d6b`
  - sidebar-dark: `395d5341a6b2cb7d3d599a4244c2c80bc034c587c064171bb5baa7e1270da50c`
- Earlier runs: `51502225687` failed because `xdotool` was not installed; fixed by adding the `xdotool` apt package. `51503220800` failed because seeding did not set SQLite `user_version`, so the app re-ran `CREATE TABLE` and panicked; fixed by setting `PRAGMA user_version = 2` and removing the bootstrap step.
- `workflow_dispatch` returned HTTP 404 because the workflow is not on the default branch; the first real run used the PR `pull_request` event instead. Publish mode was not run.

**Content caveat:** the GH artifact shows the base UI (“Getting started” only, without Stage 2 stat cards/quick actions/panels). The pipeline branch intentionally contains only pipeline files; the Stage 2 UI edits remain uncommitted on `feat/p1c-dashboard-data`. Pixel validation passes, but this artifact is not evidence of the latest Stage 2 visual revision.

## 4. Known limitations

- **GitHub Actions run executed via `pull_request`, not `workflow_dispatch`.** Manual dispatch requires the workflow on the default branch and returned 404 from the feature branch. The PR run proves build/capture/artifact mechanics on Ubuntu 22.04; publish remains untested.
- **GH artifact content is the base UI, not the latest Stage 2 UI.** The pipeline branch includes only pipeline files, while Stage 2 UI edits are uncommitted on `feat/p1c-dashboard-data`. Rerunning on the pipeline branch will keep producing the base UI unless Stage 2 files are included or the pipeline runs on a branch that contains them. This requires a PO scope decision; do not present the GH artifact as latest Stage 2 evidence.
- **Local debug binary** was used for the local capture; the GH run exercised the release build and capture path successfully.
- **No hosted-runner matrix / #17 OS evidence**; this task is screenshot capture only, not the WS4 OS matrix.
- **No live IPC/backend contract test**; the pipeline seeds a standalone SQLite database and launches the app. Backend behavior is unchanged.
- **Publish job untested** because it requires a commit/push-enabled run. It is gated behind an explicit input and never touches `main`.
- **Artifacts expire after 30 days**; README images are the durable review evidence, but they only update when the publish job runs.
- **No OCR/vision assertion in CI.** Validation is pixel-based (dimensions, luminance, variance); the GH content caveat was caught by manual vision review. A semantic/content assertion (OCR or known visual fixture) would be needed to prevent old-UI passes.
- **Window capture** uses the client window at 1366×716 with no window manager decorations; hosted runner may need the same `xvfb-run`/no-WM approach. If a WM is present, the capture strategy must be revalidated.

## 5. Safety / scope

- No application behavior, routing, storage schema, backend contracts, WS4, or Stage 2 UI logic was modified by this pipeline.
- Demo data is synthetic; provider credential is `none`; no personal data, tokens, API keys, or secrets are seeded.
- The workflow does not auto-commit to `main`, auto-merge, or publish unreviewed changes.
- The only automatic commit is behind `workflow_dispatch` + `commit_screenshots: true`, and only to a new review branch.

## 6. Recommended next step

PO decision needed before a second run: (a) approve including Stage 2 UI files in the pipeline branch so the rerun captures the latest UI (this expands the current pipeline-only scope), or (b) run the pipeline on a branch that already contains Stage 2 UI, or (c) accept the base-UI mechanics run as pipeline validation only. Do not run `commit_screenshots: true` or merge until PO reviews. If the scope is expanded, commit only the approved UI files plus any necessary pipeline/script changes, rerun, and inspect the artifact content before publish.
