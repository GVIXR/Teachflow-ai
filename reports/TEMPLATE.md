# Phase [X] — [Title]

> Report generated: [date]
> Branch: `feature/[name]`
> Base commit: [hash]
> HEAD commit: [hash]

## Task summary

[One paragraph: what this phase delivers and why.]

## Implementation details

[Key design decisions, patterns used, how it fits into the existing architecture.]

## Changed files

| File           | Change                                              |
| -------------- | --------------------------------------------------- |
| `path/to/file` | [Added / Modified / Deleted — one-line description] |

## Git diff summary

```
[output of `git diff --stat <base>..<head>`]
```

## Architecture decisions

- [Decision]: [rationale]

## Security review

| Finding       | Severity          | File:line   | Status                              |
| ------------- | ----------------- | ----------- | ----------------------------------- |
| [description] | [high/medium/low] | `file:line` | [verified / suspected / not tested] |

[If no findings: "No security issues found. Reviewed: [list what was checked]."]

## Test results

**Rust**

```
[actual cargo test output — command and result]
```

**Frontend**

```
[actual npm test / lint / typecheck / build output — command and result]
```

**Runtime** (if applicable)

```
[actual manual verification steps and observations]
```

> Only actual command output is included. Anything not run is marked "Not tested".

## Known limitations

- [Limitation or TODO for a future phase]

## Dependency changes

[New crates, npm packages, or "None".]

## Repository state

- Branch: `feature/[name]`
- Base commit: `[hash]` ([message])
- HEAD commit: `[hash]` ([message])
- Working tree: [clean / dirty — list uncommitted files if any]
- Committed: [yes / no]
- Pushed: [yes / no]
