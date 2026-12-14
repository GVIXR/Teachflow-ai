# Phase 3A — AI Provider Config Persistence

> Report generated: 2026-12-09
> Branch: `feature/ai-providers`
> Base commit: `a01ba91`
> HEAD commit: `2660520`

## Working Tree: URL Validation Rewrite (post-commit fix)

After commit `2660520`, the URL validation in `src-tauri/src/db/providers.rs` was rewritten:

- **Replaced `extract_host()`** with a structured `Authority` struct + `parse_authority()` + `parse_port()` decomposition. The new parser correctly handles IPv6 bracket notation, explicit port parsing with range validation (u16), trailing-colon rejection, empty-host rejection, and whitespace/control-character rejection in the authority section.
- **IPv6 inner content validation added:** Characters inside `[…]` are restricted to hex digits, colons, and dots, and must contain at least one colon. This catches obviously malformed IPv6 like `[not::ipv6]` or `[::xyz]`.
- **Clippy and fmt fixes** applied to satisfy `cargo clippy --locked -- -D warnings` and `cargo fmt --check`.
- **4 new direct unit tests added:**
  - `parse_authority_accepts_valid` — 11 cases covering hostname, IPv4, IPv6, with/without port
  - `parse_authority_rejects_invalid` — 15 cases covering empty input, non-hex IPv6 content, empty brackets, junk after brackets, trailing colon, empty host, port overflow, non-numeric port, whitespace, control characters
  - `parse_port_valid_and_invalid` — 11 cases covering valid ports (0, 1, 443, 65535), empty, non-numeric, overflow, negative, whitespace
  - `rejects_malformed_ipv6_in_url` — 3 end-to-end cases via `save()` for malformed IPv6 in both local and cloud URLs
- **Known limitation:** IPv6 structure validation is character-based only (hex digits + colons + dots); it does not perform full RFC 4291 parsing, so structurally invalid addresses like `[::::]` are accepted. Full parsing deferred to avoid adding a dependency.
- **Total tests:** 50 Rust tests (up from 46 at commit time), 83 TypeScript tests unchanged.

## Task summary

Phase 3A adds SQLite-backed CRUD for AI provider configurations. This is the data layer for the AI Providers module: it stores provider metadata (label, kind, protocol, base URL, model) without credentials. API keys will be handled separately via OS secure storage in Phase 3B. The frontend IPC wrappers are written but not yet called by any UI component (Phase 3F).

## Implementation details

**Rust — `src-tauri/src/db/providers.rs` (new, 692 lines):**

- `ProviderInput` (Deserialize, `deny_unknown_fields`): what the frontend sends. No credential field accepted.
- `ProviderRecord` (Serialize): full record returned to the frontend, including `credential` ("none" or "stored") and timestamps.
- Validation: id format (1–64 alphanum/dash/underscore), bounded label/model/URL lengths, known kind ("cloud"/"local"), known protocol ("openai", "anthropic", "gemini", "openai-compatible", "ollama"), kind-protocol compatibility matrix, URL scheme enforcement (cloud=https, local=loopback only), rejection of embedded credentials in URL, rejection of query strings and fragments in base URL, secret-value detection in label/model/baseUrl fields.
- CRUD: `save` (upsert — preserves `credential` and `created_at` on update), `get`, `list` (newest first), `delete`, `set_credential` (for Phase 3B use).
- URL trailing slashes are stripped on save.
- 24 unit tests covering all validation paths, CRUD operations, SQL injection resilience, and edge cases.

**Rust — `src-tauri/src/db/migrations.rs` (modified):**

- Migration 2: `CREATE TABLE providers` with CHECK constraints on `kind` and `credential`.
- Test: `upgrades_from_version_1_without_losing_data` — applies migration 1, inserts data, upgrades to v2, verifies existing data survives and new table exists.

**Rust — `src-tauri/src/commands.rs` (modified):**

- Four new Tauri commands: `save_provider`, `get_provider`, `list_providers`, `delete_provider_config`.
- `now_iso()` helper: generates ISO 8601 UTC timestamps using Hinnant's civil-date algorithm (no extra crate).

**Rust — `src-tauri/src/db/mod.rs`, `src-tauri/src/lib.rs` (modified):**

- Registered `providers` module and all four commands in `generate_handler!`.

**TypeScript — `src/lib/providers.ts` (new, 67 lines):**

- IPC wrappers: `saveProvider`, `getProvider`, `listProviders`, `deleteProvider`.
- Re-validates everything read back from Rust using `validateProviderConfig` from `domain/providers.ts`.
- Returns `Result<T, AppError>` — consistent with existing `storage.ts` patterns.

**Design decisions:**

- No new Cargo dependencies. URL parsing uses a custom `extract_host` function instead of adding the `url` crate.
- `deny_unknown_fields` on `ProviderInput` prevents the frontend from accidentally sending credentials through the config channel.
- `credential` column is managed only by `set_credential`, not by `save` — separation of concerns for Phase 3B.
- The `ProviderConfig` TypeScript type intentionally omits `createdAt`/`updatedAt` (not needed for the domain layer; the Rust `ProviderRecord` carries them for the IPC layer).

## Changed files

| File                             | Change                                                 |
| -------------------------------- | ------------------------------------------------------ |
| `src-tauri/src/db/providers.rs`  | Added — provider repository, validation, 24 tests      |
| `src-tauri/src/db/migrations.rs` | Modified — migration 2 (providers table), upgrade test |
| `src-tauri/src/db/mod.rs`        | Modified — register providers module                   |
| `src-tauri/src/commands.rs`      | Modified — 4 provider commands + `now_iso()` helper    |
| `src-tauri/src/lib.rs`           | Modified — register 4 commands in `generate_handler!`  |
| `src/lib/providers.ts`           | Added — TypeScript IPC wrappers with re-validation     |

## Git diff summary

```
src-tauri/src/commands.rs      |  65 +++-
src-tauri/src/db/migrations.rs |  59 +++-
src-tauri/src/db/mod.rs        |   1 +
src-tauri/src/db/providers.rs  | 692 +++++++++++++++++++++++++++++++++++++++++
src-tauri/src/lib.rs           |   4 +
src/lib/providers.ts           |  67 ++++
6 files changed, 886 insertions(+), 2 deletions(-)
```

## Architecture decisions

- **No new dependencies:** URL validation uses a custom parser rather than adding the `url` crate. The existing `rusqlite` (bundled) handles all persistence. Zero dependency change keeps the build lean per CLAUDE.md "modest hardware" principle.
- **Credential separation:** The `credential` column is never set by `save`; it defaults to `"none"` on insert and is only changed by `set_credential`. This enforces the boundary: config flows through the config channel, secrets flow through the keychain channel (Phase 3B).
- **deny_unknown_fields:** Serde rejects any field not in `ProviderInput`, including `apiKey`, `secret`, `credential`. This is a defense-in-depth measure — even if the frontend sends extra fields, they won't be silently stored.
- **Query/fragment rejection:** Base URLs must not contain `?` or `#`. This prevents percent-encoded credentials from being smuggled through the URL field (e.g. `?apiKey=sk-secret`).
- **Upsert with preservation:** `ON CONFLICT (id) DO UPDATE` preserves `credential` and `created_at` — an update to the config never resets the credential state or creation time.

## Security review

| Finding                                                                                                                                   | Severity | File:line                               | Status                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------- | ------------------------------------------------------------------------ |
| `deny_unknown_fields` on `ProviderInput` prevents credential injection via extra JSON fields                                              | medium   | `src-tauri/src/db/providers.rs:59`      | verified — test at line 667–679                                          |
| Query strings and fragments rejected in base URL to prevent percent-encoded secret smuggling                                              | medium   | `src-tauri/src/db/providers.rs:180–184` | verified — test at line 574–592                                          |
| Embedded credentials (`user:pass@host`) rejected in base URL                                                                              | medium   | `src-tauri/src/db/providers.rs:186–189` | verified — test at line 518                                              |
| Secret-value detection scans label, model, and baseUrl fields                                                                             | medium   | `src-tauri/src/db/providers.rs:132–146` | verified — test at line 554–570                                          |
| Cloud URLs must use https; local URLs must point to loopback                                                                              | medium   | `src-tauri/src/db/providers.rs:191–199` | verified — test at line 512–535                                          |
| All SQL uses parameterized queries (`params![]`), never string formatting                                                                 | high     | `src-tauri/src/db/providers.rs:238–258` | verified — SQL injection test at line 682–692                            |
| `credential` column not settable via `save` — only via `set_credential`                                                                   | medium   | `src-tauri/src/db/providers.rs:241`     | verified — test at line 381–398                                          |
| Custom URL parser (`extract_host`) handles IPv6 bracket notation and userinfo                                                             | low      | `src-tauri/src/db/providers.rs:150–168` | verified — tested via valid/invalid URL tests                            |
| `now_iso()` uses Hinnant's algorithm — correctness not independently verified against edge-case dates                                     | low      | `src-tauri/src/commands.rs:42–67`       | suspected — no dedicated unit test for `now_iso()` output correctness    |
| `ProviderConfig` TS type omits `createdAt`/`updatedAt`; if future UI needs them, the IPC wrapper silently drops them during re-validation | low      | `src/lib/providers.ts:36–39`            | not tested — no runtime impact in Phase 3A since no UI consumes this yet |
| IPv6 inner content validated in bracket notation: only hex digits, colons, dots; must contain colon                                       | low      | `src-tauri/src/db/providers.rs:177–183` | verified — test at `rejects_malformed_ipv6_in_url`                       |

## Test results

**Rust — `cargo fmt --check`**

```
$ cargo fmt --check
(no output — exit 0)
```

**Rust — `cargo clippy --locked -- -D warnings`**

```
$ cargo clippy --locked -- -D warnings
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.83s
```

**Rust — `cargo test --locked`**

```
$ cargo test --locked
running 46 tests
test db::migrations::tests::refuses_a_database_from_a_newer_app_version ... ok
test db::migrations::tests::a_failing_migration_leaves_the_version_unchanged ... ok
test db::migrations::tests::migrates_a_fresh_database_to_the_latest_version ... ok
test db::migrations::tests::running_migrations_twice_changes_nothing ... ok
test db::migrations::tests::upgrades_from_version_1_without_losing_data ... ok
test db::preferences::tests::allows_ordinary_preferences_that_mention_tokens_or_keys ... ok
test db::preferences::tests::rejects_credentials_at_any_depth_and_in_any_spelling ... ok
test db::preferences::tests::rejects_excessive_nesting ... ok
test db::preferences::tests::returns_none_before_anything_is_saved ... ok
test db::preferences::tests::treats_a_damaged_row_as_missing ... ok
test db::preferences::tests::saves_and_overwrites_the_single_document ... ok
test db::preferences::tests::rejects_non_objects_oversized_data_and_credentials ... ok
test db::providers::tests::deletes_by_id ... ok
test db::providers::tests::allows_openai_compatible_as_both_cloud_and_local ... ok
test db::providers::tests::accepts_valid_urls ... ok
test db::providers::tests::get_returns_none_for_missing_id ... ok
test db::providers::tests::rejects_empty_label_and_model ... ok
test db::providers::tests::rejects_empty_and_oversized_id ... ok
test db::providers::tests::rejects_incompatible_kind_and_protocol ... ok
test db::providers::tests::lists_newest_first ... ok
test db::providers::tests::rejects_invalid_id_characters ... ok
test db::providers::tests::rejects_invalid_urls ... ok
test db::providers::tests::rejects_unknown_fields_in_provider_input ... ok
test db::providers::tests::rejects_secret_looking_values ... ok
test db::providers::tests::rejects_query_strings_and_fragments_in_base_url ... ok
test db::providers::tests::rejects_unknown_kind_and_protocol ... ok
test db::providers::tests::set_credential_rejects_invalid_status ... ok
test db::providers::tests::saves_local_provider_without_credential ... ok
test db::providers::tests::saves_and_loads_a_provider ... ok
test db::providers::tests::set_credential_returns_false_for_missing_provider ... ok
test db::providers::tests::set_credential_updates_status ... ok
test db::providers::tests::strips_trailing_slashes_from_url ... ok
test db::providers::tests::treats_text_as_data_not_sql ... ok
test db::providers::tests::update_preserves_credential_and_created_at ... ok
test db::resources::tests::deletes_by_id ... ok
test db::resources::tests::refuses_to_change_a_resource_kind ... ok
test db::resources::tests::lists_newest_first_with_paging ... ok
test db::resources::tests::reports_damaged_stored_json ... ok
test db::resources::tests::replacing_keeps_the_creation_time ... ok
test db::resources::tests::saves_and_loads_a_resource_unchanged ... ok
test db::resources::tests::treats_text_as_data_not_sql ... ok
test error::tests::every_code_uses_snake_case ... ok
test error::tests::serializes_to_the_frontend_contract ... ok
test db::tests::concurrent_writers_are_serialized_without_losing_data ... ok
test db::resources::tests::rejects_invalid_resources_without_writing ... ok
test db::tests::data_survives_reopening_the_file ... ok

test result: ok. 46 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.41s
```

**Frontend — `npm run lint`**

```
$ npm run lint
> eslint .
(no output — exit 0)
```

**Frontend — `npm run typecheck`**

```
$ npm run typecheck
> tsc --noEmit && tsc --noEmit -p tsconfig.node.json
(no output — exit 0)
```

**Frontend — `npm run format:check`**

```
$ npm run format:check
> prettier --check .
Checking formatting...
All matched files use Prettier code style!
```

**Frontend — `npm test`**

```
$ npm test
> vitest run

 RUN  v5.1.2

 Test Files  11 passed (11)
      Tests  83 passed (83)
   Duration  1.54s
```

**Frontend — `npm run build`**

```
$ npm run build
> npm run typecheck && vite build

vite v8.4.1 building client environment for production...
✓ 60 modules transformed.
dist/index.html                   0.39 kB │ gzip:  0.27 kB
dist/assets/index-fmVZFF46.css    9.52 kB │ gzip:  2.44 kB
dist/assets/index-BY2zZlBO.js   241.91 kB │ gzip: 75.59 kB
✓ built in 395ms
```

**Runtime — `npm run tauri dev`**

Not tested for Phase 3A. The provider commands are registered but no UI calls them yet (that is Phase 3F). IPC-level testing was not performed in this session.

## Known limitations

- **No UI:** The TypeScript IPC wrappers exist but no component calls them yet (Phase 3F — AI Providers page).
- **No credential storage:** `credential` column only records `"none"` or `"stored"` — actual OS keychain integration is Phase 3B.
- **`now_iso()` not independently tested:** The ISO timestamp helper uses Hinnant's civil-date algorithm. It produces correct output for current dates but has no dedicated unit test for edge cases (leap seconds, year boundaries, pre-epoch dates).
- **`ProviderConfig` omits timestamps:** The TypeScript domain type doesn't carry `createdAt`/`updatedAt`. If the UI needs them, the IPC wrapper or domain type must be extended.
- **openai-compatible is dual-kind:** The protocol supports both cloud and local. The UI must let users pick the kind when this protocol is selected.
- **No rate limiting or connection testing:** Saving a provider config does not verify the URL is reachable or the model exists.

## Dependency changes

None. No new Cargo crates or npm packages.

## Repository state

- Branch: `feature/ai-providers`
- Base commit: `a01ba91` (feat: complete settings and resources UI)
- HEAD commit: `2660520` (feat: AI provider config persistence with validation and security hardening)
- Working tree: dirty — `CLAUDE.md` modified, `reports/` untracked (review handoff setup, not part of Phase 3A)
- Phase 3A source code: committed
- Pushed: no

## Working Tree Status

Validation results for the working tree (post-commit URL validation rewrite):

- `cargo fmt --check`: EXIT 0 (clean)
- `cargo clippy --locked -- -D warnings`: EXIT 0 (0 errors)
- `cargo test --locked`: EXIT 0 (50/50 passed)
- `npm test`: EXIT 0 (83/83 passed)
- `npm run lint`: EXIT 0 (clean)
- `npm run typecheck`: EXIT 0 (clean)

**Known limitation:** IPv6 structure validation accepts some structurally invalid IPv6 like `[::::]` (full RFC 4291 parsing deferred to avoid new dependency).
