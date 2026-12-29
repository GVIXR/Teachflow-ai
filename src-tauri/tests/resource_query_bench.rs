//! Measures how long searching My Resources takes in Rust and SQLite (#23).
//! Ignored by default: timings depend on the machine, so CI never fails on them.
//!
//! ```text
//! cd src-tauri
//! cargo test --release --locked --test resource_query_bench -- --ignored --nocapture
//! ```
//!
//! `TEACHFLOW_BENCH_RESOURCES` changes the library size (default 1000).
//! How to read the numbers: `docs/benchmarks/resource-query.md`.

use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
use teachflow_ai_lib::db::Database;
use teachflow_ai_lib::db::resources::{self, Resource, ResourceQuery, ResourceSort};

const DEFAULT_RESOURCES: usize = 1000;
const WARM_SAMPLES: usize = 500;
const COLD_SAMPLES: usize = 100;
const PAGE: u32 = 20;
const TARGET: Duration = Duration::from_millis(500);

/// Deleted when dropped, also when the benchmark fails.
struct TempDir(PathBuf);

impl TempDir {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!("teachflow-bench-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        Self(dir)
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// A quiz of 5 to 50 questions. Documents live in the same table as the
/// searched columns, so their size affects a scan.
fn resource(i: usize) -> Resource {
    let subjects = ["Matematika", "Science", "Bahasa Indonesia", "History"];
    let topics = ["Fotosintesis", "Fractions", "Teks Prosedur", "World War II"];
    let title = format!("{} — latihan {i}", topics[i % topics.len()]);
    let questions: Vec<Value> = (0..5 + i % 46)
        .map(|q| {
            json!({
                "type": "multiple-choice",
                "prompt": format!("Question {q}: which statement about this topic is correct?"),
                "options": ["The first statement", "The second statement",
                            "The third statement", "The fourth statement"],
                "correctOption": q % 4,
                "explanation": "A short explanation that a teacher can read out in class.",
            })
        })
        .collect();
    // Spread over the year, so that sorting has real work to do.
    let day = i * 7 % 336;
    let time = format!(
        "2026-{:02}-{:02}T{:02}:{:02}:00.000Z",
        day / 28 + 1,
        day % 28 + 1,
        i % 24,
        i % 60
    );
    Resource {
        id: format!("bench-{i}"),
        kind: "quiz".into(),
        title: title.clone(),
        content: json!({ "title": title, "questions": questions }),
        metadata: json!({
            "createdAt": time,
            "updatedAt": time,
            "language": if i.is_multiple_of(3) { "en" } else { "id" },
            "subject": subjects[i / 4 % subjects.len()],
            "topic": topics[i % topics.len()],
        }),
    }
}

fn page(offset: u32) -> ResourceQuery {
    ResourceQuery {
        limit: PAGE,
        offset,
        ..Default::default()
    }
}

fn scenarios(count: usize) -> Vec<(&'static str, ResourceQuery)> {
    let search = |text: &str| ResourceQuery {
        search: Some(text.into()),
        ..page(0)
    };
    let last_page = (count.saturating_sub(1) / PAGE as usize * PAGE as usize) as u32;
    vec![
        ("first page, no filter", page(0)),
        ("last page, no filter", page(last_page)),
        ("search, many matches", search("latihan")),
        (
            "search, few matches",
            search(&format!("latihan {}", count - 1)),
        ),
        ("search, no match", search("tidak ada yang cocok")),
        (
            "language filter",
            ResourceQuery {
                language: Some("id".into()),
                ..page(0)
            },
        ),
        (
            "sort by title",
            ResourceQuery {
                sort: ResourceSort::TitleAsc,
                ..page(0)
            },
        ),
        (
            "search + filters + title sort",
            ResourceQuery {
                kind: Some("quiz".into()),
                language: Some("id".into()),
                sort: ResourceSort::TitleDesc,
                ..search("foto")
            },
        ),
    ]
}

/// Nearest-rank percentile of sorted samples.
fn percentile(sorted: &[Duration], percent: usize) -> Duration {
    sorted[(sorted.len() * percent).div_ceil(100).max(1) - 1]
}

fn report(name: &str, mode: &str, matches: u32, mut samples: Vec<Duration>) -> Duration {
    samples.sort();
    let ms = |d: Duration| d.as_secs_f64() * 1000.0;
    let p95 = percentile(&samples, 95);
    println!(
        "| {name} | {mode} | {matches} | {:.2} | {:.2} | {:.2} | {:.2} |",
        ms(samples[0]),
        ms(percentile(&samples, 50)),
        ms(p95),
        ms(samples[samples.len() - 1]),
    );
    p95
}

fn timed(db: &Database, query: &ResourceQuery) -> (Duration, u32) {
    let start = Instant::now();
    let page = resources::query(db, query).unwrap();
    (start.elapsed(), page.total)
}

fn fill(path: &Path, count: usize) {
    let db = Database::open(path).unwrap();
    for i in 0..count {
        resources::save(&db, &resource(i)).unwrap();
    }
}

#[test]
#[ignore = "benchmark: run it by hand, in release mode"]
fn resource_query_timings() {
    let count = std::env::var("TEACHFLOW_BENCH_RESOURCES").map_or(DEFAULT_RESOURCES, |value| {
        value
            .parse()
            .ok()
            .filter(|n| *n > 0)
            .expect("TEACHFLOW_BENCH_RESOURCES must be a number above 0")
    });
    let dir = TempDir::new();
    let path = dir.0.join("bench.db");
    fill(&path, count);

    println!(
        "\n{} {}, {} CPUs, {} build, {count} resources, {:.1} MiB database\n",
        std::env::consts::OS,
        std::env::consts::ARCH,
        std::thread::available_parallelism().map_or(0, |n| n.get()),
        if cfg!(debug_assertions) {
            "DEBUG"
        } else {
            "release"
        },
        std::fs::metadata(&path).unwrap().len() as f64 / (1024.0 * 1024.0),
    );
    println!("| Query | Connection | Matches | Min ms | p50 ms | p95 ms | Max ms |");
    println!("| --- | --- | ---: | ---: | ---: | ---: | ---: |");

    let mut worst = Duration::ZERO;
    for (name, query) in scenarios(count) {
        // Cold: a connection that has read nothing yet. Opening it isn't timed.
        let mut matches = 0;
        let cold = (0..COLD_SAMPLES)
            .map(|_| {
                let (time, total) = timed(&Database::open(&path).unwrap(), &query);
                matches = total;
                time
            })
            .collect();
        worst = worst.max(report(name, "cold", matches, cold));

        let db = Database::open(&path).unwrap();
        timed(&db, &query);
        let warm = (0..WARM_SAMPLES).map(|_| timed(&db, &query).0).collect();
        worst = worst.max(report(name, "warm", matches, warm));
    }
    println!(
        "\nWorst p95: {:.2} ms. Target: under {} ms ({}).",
        worst.as_secs_f64() * 1000.0,
        TARGET.as_millis(),
        if worst < TARGET { "met" } else { "NOT met" }
    );
}
