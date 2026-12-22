//! Cancellable runs. A long piece of work (a provider request, an agent
//! process) runs as its own tokio task, registered under a run id the
//! frontend chose; `cancel_run` aborts that task. Aborting drops the task's
//! future, so whatever it owns is dropped too: an HTTP request is abandoned
//! and a child process started with `kill_on_drop(true)` is killed.

use crate::error::{CommandError, ErrorCode};
use std::collections::HashMap;
use std::future::Future;
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use tokio::task::AbortHandle;

const MAX_RUN_ID_LENGTH: usize = 64;

/// Runs in progress, by run id. Held as app state.
#[derive(Default)]
pub struct RunRegistry {
    runs: Mutex<HashMap<String, Entry>>,
    next_generation: AtomicU64,
}

struct Entry {
    /// Tells this run apart from a later one that reuses its id.
    generation: u64,
    abort: AbortHandle,
}

/// Run ids are 1–64 characters of A–Z, a–z, 0–9, `-` or `_`.
pub fn check_run_id(id: &str) -> Result<(), CommandError> {
    let valid = !id.is_empty()
        && id.len() <= MAX_RUN_ID_LENGTH
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if valid {
        Ok(())
    } else {
        Err(CommandError::new(
            ErrorCode::ValidationFailed,
            "Run id must be 1–64 characters of A–Z, a–z, 0–9, - or _.",
        ))
    }
}

pub fn cancelled() -> CommandError {
    CommandError::new(ErrorCode::Cancelled, "The run was cancelled.")
}

/// Removes the entry and aborts the task when the run ends, including when
/// the caller stops waiting (its future is dropped): no task outlives it.
struct Registration<'a> {
    registry: &'a RunRegistry,
    id: String,
    generation: u64,
    abort: AbortHandle,
}

impl Drop for Registration<'_> {
    fn drop(&mut self) {
        self.abort.abort();
        let mut runs = self.registry.lock();
        if runs
            .get(&self.id)
            .is_some_and(|entry| entry.generation == self.generation)
        {
            runs.remove(&self.id);
        }
    }
}

impl RunRegistry {
    fn lock(&self) -> std::sync::MutexGuard<'_, HashMap<String, Entry>> {
        self.runs
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Runs `work` as a task registered under `run_id` and waits for it.
    /// Returns `cancelled` if `cancel` aborted it, and `validation_failed` if
    /// the id is malformed or already in use by a run still in progress.
    pub async fn run_cancellable<T, F>(&self, run_id: &str, work: F) -> Result<T, CommandError>
    where
        T: Send + 'static,
        F: Future<Output = Result<T, CommandError>> + Send + 'static,
    {
        check_run_id(run_id)?;
        let generation = self.next_generation.fetch_add(1, Ordering::Relaxed);
        let (task, _registration) = {
            let mut runs = self.lock();
            if runs.contains_key(run_id) {
                return Err(CommandError::new(
                    ErrorCode::ValidationFailed,
                    "A run with this id is already in progress.",
                ));
            }
            // Spawned while the lock is held, so a cancel for this id can
            // never miss the task.
            let task = tokio::spawn(work);
            let abort = task.abort_handle();
            runs.insert(
                run_id.to_owned(),
                Entry {
                    generation,
                    abort: abort.clone(),
                },
            );
            let registration = Registration {
                registry: self,
                id: run_id.to_owned(),
                generation,
                abort,
            };
            (task, registration)
        };

        match task.await {
            Ok(result) => result,
            Err(error) if error.is_cancelled() => Err(cancelled()),
            Err(_) => Err(CommandError::new(
                ErrorCode::Unexpected,
                "The run stopped unexpectedly.",
            )),
        }
    }

    /// Aborts the run with this id. Returns whether one was in progress.
    pub fn cancel(&self, run_id: &str) -> bool {
        match self.lock().get(run_id) {
            Some(entry) => {
                entry.abort.abort();
                true
            }
            None => false,
        }
    }

    #[cfg(test)]
    fn len(&self) -> usize {
        self.lock().len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use std::time::{Duration, Instant};

    #[tokio::test]
    async fn returns_the_result_and_forgets_the_run() {
        let registry = RunRegistry::default();
        let value = registry
            .run_cancellable("run-1", async { Ok(42) })
            .await
            .unwrap();
        assert_eq!(value, 42);
        assert_eq!(registry.len(), 0);
        assert!(!registry.cancel("run-1"));
    }

    #[tokio::test]
    async fn passes_errors_through() {
        let registry = RunRegistry::default();
        let error = registry
            .run_cancellable::<(), _>("run-1", async {
                Err(CommandError::new(ErrorCode::ProviderFailed, "boom"))
            })
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::ProviderFailed);
    }

    #[tokio::test]
    async fn cancel_stops_a_run_in_progress() {
        let registry = Arc::new(RunRegistry::default());
        let canceller = {
            let registry = registry.clone();
            tokio::spawn(async move {
                // Wait until the run is registered, then cancel it.
                while !registry.cancel("slow") {
                    tokio::time::sleep(Duration::from_millis(5)).await;
                }
            })
        };
        let started = Instant::now();
        let error = registry
            .run_cancellable::<(), _>("slow", async {
                tokio::time::sleep(Duration::from_secs(60)).await;
                Ok(())
            })
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::Cancelled);
        assert!(started.elapsed() < Duration::from_secs(2));
        canceller.await.unwrap();
        assert_eq!(registry.len(), 0);
    }

    #[tokio::test]
    async fn cancelling_drops_what_the_task_owns() {
        struct SetOnDrop(Arc<std::sync::atomic::AtomicBool>);
        impl Drop for SetOnDrop {
            fn drop(&mut self) {
                self.0.store(true, Ordering::SeqCst);
            }
        }
        let dropped = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let registry = Arc::new(RunRegistry::default());
        // Owned by the future itself, so it exists even if the task is
        // aborted before its first poll.
        let guard = SetOnDrop(dropped.clone());
        let canceller = {
            let registry = registry.clone();
            tokio::spawn(async move {
                while !registry.cancel("owner") {
                    tokio::time::sleep(Duration::from_millis(5)).await;
                }
            })
        };
        let result = registry
            .run_cancellable::<(), _>("owner", async move {
                let _guard = guard;
                tokio::time::sleep(Duration::from_secs(60)).await;
                Ok(())
            })
            .await;
        assert_eq!(result.unwrap_err().code, ErrorCode::Cancelled);
        canceller.await.unwrap();
        assert!(dropped.load(Ordering::SeqCst));
    }

    #[tokio::test]
    async fn unknown_ids_return_false() {
        let registry = RunRegistry::default();
        assert!(!registry.cancel("nothing-here"));
    }

    #[tokio::test]
    async fn rejects_an_id_already_running() {
        let registry = Arc::new(RunRegistry::default());
        let first = {
            let registry = registry.clone();
            tokio::spawn(async move {
                registry
                    .run_cancellable::<(), _>("dup", async {
                        tokio::time::sleep(Duration::from_secs(60)).await;
                        Ok(())
                    })
                    .await
            })
        };
        while registry.len() == 0 {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        let error = registry
            .run_cancellable("dup", async { Ok(()) })
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::ValidationFailed);
        assert!(registry.cancel("dup"));
        assert_eq!(first.await.unwrap().unwrap_err().code, ErrorCode::Cancelled);
    }

    #[tokio::test]
    async fn dropping_the_caller_aborts_the_task() {
        let registry = Arc::new(RunRegistry::default());
        let caller = {
            let registry = registry.clone();
            tokio::spawn(async move {
                registry
                    .run_cancellable::<(), _>("orphan", async {
                        tokio::time::sleep(Duration::from_secs(60)).await;
                        Ok(())
                    })
                    .await
            })
        };
        while registry.len() == 0 {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        caller.abort();
        let _ = caller.await;
        assert_eq!(registry.len(), 0);
    }

    #[test]
    fn validates_run_ids() {
        for id in ["a", "run_1-x", &"x".repeat(64)] {
            assert!(check_run_id(id).is_ok(), "{id}");
        }
        for id in ["", "has space", "../x", "ü", &"x".repeat(65)] {
            assert_eq!(
                check_run_id(id).unwrap_err().code,
                ErrorCode::ValidationFailed,
                "{id}"
            );
        }
    }

    #[tokio::test]
    async fn rejects_malformed_ids_before_running() {
        let registry = RunRegistry::default();
        let error = registry
            .run_cancellable("bad id", async { Ok(()) })
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::ValidationFailed);
    }
}
