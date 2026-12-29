//! Signing in to an agent app with its own command. TeachFlow only starts it
//! and learns whether it succeeded: the browser page, the password and the
//! tokens stay between the teacher, their browser and the vendor's program.

use super::AgentId;
use super::process::agent_command;
use crate::error::{CommandError, ErrorCode};
use std::path::Path;
use std::process::Stdio;
use std::time::Duration;
use tokio::process::{Child, Command};

/// Time to find a password and a second factor.
const LOGIN_TIMEOUT: Duration = Duration::from_secs(10 * 60);

/// Needed to open the teacher's browser on Linux, on top of what every agent
/// program gets.
const BROWSER_ENV: &[&str] = &[
    "DISPLAY",
    "WAYLAND_DISPLAY",
    "XAUTHORITY",
    "BROWSER",
    "DESKTOP_SESSION",
    "KDE_FULL_SESSION",
    "KDE_SESSION_VERSION",
];

/// A sign-in in progress. Unlike `ProcessTree`, dropping it stops only the
/// vendor's program: the browser it opened may be its child, and closing the
/// teacher's browser would be wrong.
struct Login(Child);

#[cfg(unix)]
impl Drop for Login {
    fn drop(&mut self) {
        // Ask first: npm's launcher script passes this on to the real program,
        // which a hard kill would leave behind, still holding its port.
        let pid = self
            .0
            .id()
            .and_then(|id| i32::try_from(id).ok())
            .and_then(rustix::process::Pid::from_raw);
        let Some(pid) = pid else { return };
        let _ = rustix::process::kill_process(pid, rustix::process::Signal::TERM);
        let deadline = std::time::Instant::now() + Duration::from_secs(1);
        while matches!(self.0.try_wait(), Ok(None)) && std::time::Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(5));
        }
        // Still there: `kill_on_drop` ends it.
    }
}

/// Opens the vendor's sign-in page in the browser and waits until it is done.
pub async fn sign_in(id: AgentId, program: &Path) -> Result<(), CommandError> {
    match id {
        AgentId::Codex => {
            let mut command = agent_command(program, &std::env::temp_dir());
            command.arg("login");
            run_login(&mut command, id, LOGIN_TIMEOUT).await
        }
        // agy only signs in inside its own interactive terminal screen.
        AgentId::Agy => Err(CommandError::new(
            ErrorCode::ValidationFailed,
            "Antigravity can only be signed in to from a terminal.",
        )),
    }
}

async fn run_login(
    command: &mut Command,
    id: AgentId,
    timeout: Duration,
) -> Result<(), CommandError> {
    command
        .envs(
            BROWSER_ENV
                .iter()
                .filter_map(|name| Some((name, std::env::var_os(name)?))),
        )
        // The output holds a one-time sign-in link: never read or log it. The
        // browser also inherits it, so waiting for its end could take forever.
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    let failed = |message: String| CommandError::new(ErrorCode::ProviderFailed, message);
    let mut login = Login(
        command
            .spawn()
            .map_err(|_| failed(format!("{} could not be started.", id.name())))?,
    );
    match tokio::time::timeout(timeout, login.0.wait()).await {
        Ok(Ok(status)) if status.success() => Ok(()),
        Ok(_) => Err(failed(format!(
            "Signing in to {} was not completed.",
            id.name()
        ))),
        Err(_) => Err(failed(format!(
            "Signing in to {} took too long.",
            id.name()
        ))),
    }
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::path::PathBuf;

    /// Stands in for the vendor's program: starts a "browser" (its pid goes
    /// to a file), then runs `then`.
    struct Fake {
        dir: PathBuf,
        command: Command,
    }

    impl Fake {
        fn new(name: &str, then: &str) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "teachflow-login-test-{}-{name}",
                std::process::id()
            ));
            std::fs::create_dir_all(&dir).unwrap();
            let mut command = agent_command(Path::new("/bin/sh"), &dir);
            command.args([
                "-c",
                &format!("sleep 30 & echo $! > pid.tmp; mv pid.tmp pid; {then}"),
            ]);
            Self { dir, command }
        }

        async fn browser(&self) -> rustix::process::Pid {
            for _ in 0..500 {
                if let Ok(text) = std::fs::read_to_string(self.dir.join("pid")) {
                    return rustix::process::Pid::from_raw(text.trim().parse().unwrap()).unwrap();
                }
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
            panic!("the program did not start");
        }
    }

    /// Whether the browser survived; ends it either way.
    fn close(browser: rustix::process::Pid) -> bool {
        rustix::process::kill_process(browser, rustix::process::Signal::KILL).is_ok()
    }

    const LONG: Duration = Duration::from_secs(10);

    #[tokio::test]
    async fn succeeds_without_waiting_for_or_closing_the_browser() {
        let mut fake = Fake::new("ok", "exit 0");
        run_login(&mut fake.command, AgentId::Codex, LONG)
            .await
            .unwrap();
        assert!(close(fake.browser().await));
        std::fs::remove_dir_all(&fake.dir).unwrap();
    }

    #[tokio::test]
    async fn reports_a_sign_in_that_was_not_completed() {
        let mut fake = Fake::new("failed", "exit 1");
        let error = run_login(&mut fake.command, AgentId::Codex, LONG)
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::ProviderFailed);
        assert!(error.message.contains("not completed"));
        assert!(close(fake.browser().await));
        std::fs::remove_dir_all(&fake.dir).unwrap();
    }

    #[tokio::test]
    async fn stopping_asks_the_program_to_quit_and_keeps_the_browser() {
        // Records the polite request, as npm's launcher relies on it.
        let mut fake = Fake::new(
            "stop",
            "trap 'touch asked; exit 0' TERM; touch ready; while :; do sleep 0.05; done",
        );
        let ready = fake.dir.join("ready");
        let started = std::time::Instant::now();
        tokio::select! {
            _ = run_login(&mut fake.command, AgentId::Codex, LONG) => panic!("must not finish"),
            _ = async {
                while !ready.exists() && started.elapsed() < LONG {
                    tokio::time::sleep(Duration::from_millis(10)).await;
                }
            } => {}
        }
        assert!(fake.dir.join("asked").exists());
        assert!(close(fake.browser().await));
        std::fs::remove_dir_all(&fake.dir).unwrap();
    }

    #[tokio::test]
    async fn gives_up_after_the_timeout() {
        let mut fake = Fake::new("slow", "exec sleep 30");
        let error = run_login(
            &mut fake.command,
            AgentId::Codex,
            Duration::from_millis(500),
        )
        .await
        .unwrap_err();
        assert!(error.message.contains("too long"));
        assert!(close(fake.browser().await));
        std::fs::remove_dir_all(&fake.dir).unwrap();
    }

    #[tokio::test]
    async fn agy_must_be_signed_in_from_a_terminal() {
        let error = sign_in(AgentId::Agy, Path::new("/bin/sh"))
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::ValidationFailed);
    }
}
