# Resource query benchmark

How long `query_resources` (search, filter, sort and page in My Resources) takes in Rust and SQLite. Issue #23.

## Run it

```bash
cd src-tauri
cargo test --release --locked --test resource_query_bench -- --ignored --nocapture
```

Set `TEACHFLOW_BENCH_RESOURCES=10000` for another library size. The benchmark is ignored in normal test runs, so CI never fails on timing.

## Target

p95 under 500 ms with 1,000 resources. Following the default in FD-05, this is a **target, not a release gate**, until a reference teacher laptop is chosen.

## Results (2026-12-28)

Cloud Linux x86_64 machine, 2 virtual CPUs (Intel Xeon 2.10 GHz), 7.8 GiB memory, release build.

| Library          | Database | Worst p95 | Slowest query        |
| ---------------- | -------: | --------: | -------------------- |
| 1,000 resources  |  8.7 MiB |   2.51 ms | last page, no filter |
| 10,000 resources | 87.2 MiB |  34.41 ms | last page, no filter |

With 1,000 resources:

| Query                         | Matches | Cold p50 ms | Cold p95 ms | Warm p50 ms | Warm p95 ms |
| ----------------------------- | ------: | ----------: | ----------: | ----------: | ----------: |
| first page, no filter         |    1000 |        0.62 |        0.67 |        0.53 |        0.60 |
| last page, no filter          |    1000 |        2.32 |        2.51 |        2.29 |        2.39 |
| search, many matches          |    1000 |        0.72 |        0.75 |        0.63 |        0.68 |
| search, few matches           |       1 |        1.34 |        1.39 |        1.09 |        1.14 |
| search, no match              |       0 |        1.43 |        1.55 |        1.09 |        1.27 |
| language filter               |     666 |        0.63 |        0.75 |        0.55 |        0.59 |
| sort by title                 |    1000 |        1.07 |        1.19 |        1.06 |        1.10 |
| search + filters + title sort |     166 |        1.47 |        1.53 |        1.38 |        1.47 |

## Method

- An on-disk database of generated quizzes with 5 to 50 questions each, pages of 20.
- **Cold:** 100 samples, each on a newly opened connection (opening is not timed). The operating system may still have the file in memory.
- **Warm:** 500 samples on one connection, after one untimed query.
- Percentiles use the nearest-rank method.

## Limits

- Not measured: the call between the webview and Rust, rendering, and typing delay.
- Not measured: a teacher's laptop, a slow hard disk, a first read after a restart, Windows or macOS.
- The titles repeat a few topics, so real libraries will match differently.

## Conclusion

No extra index or full-text search is needed for 1,000 resources. Pages far into a large library cost the most, because `OFFSET` walks past every earlier row.
