//! Starting and stopping agent programs: which environment they see, and
//! making sure nothing they started outlives the run.

use std::ffi::OsStr;
use std::path::Path;
use std::process::{ExitStatus, Stdio};
use std::time::{Duration, Instant};
use tokio::process::{Child, Command};

/// How long to wait for a killed program to be gone, so its folder can be
/// deleted. Being killed takes milliseconds; this only bounds a stuck one.
const EXIT_WAIT: Duration = Duration::from_secs(1);

/// Variables an agent may see. Everything else is withheld, because the
/// environment can hold keys the agent must not read or bill to
/// (`OPENAI_API_KEY`, `AWS_*`, `GITHUB_TOKEN`, …) and no list of those is ever
/// complete. These are what a CLI needs to start, find its own sign-in, reach
/// the network and show text correctly.
const ALLOWED_ENV: &[&str] = &[
    // Finding programs and the user's folders.
    "PATH",
    "HOME",
    "USER",
    "LOGNAME",
    "SHELL",
    "TMPDIR",
    "TEMP",
    "TMP",
    "CODEX_HOME",
    // Language and terminal.
    "LANG",
    "LANGUAGE",
    "TZ",
    "TERM",
    // Sign-ins kept in the desktop keyring.
    "DBUS_SESSION_BUS_ADDRESS",
    // Network access behind a school's proxy or certificate.
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
    "NO_PROXY",
    "SSL_CERT_FILE",
    "SSL_CERT_DIR",
    "NODE_EXTRA_CA_CERTS",
    // macOS and Windows basics.
    "__CF_USER_TEXT_ENCODING",
    "SYSTEMROOT",
    "SYSTEMDRIVE",
    "WINDIR",
    "COMSPEC",
    "PATHEXT",
    "USERNAME",
    "USERPROFILE",
    "HOMEDRIVE",
    "HOMEPATH",
    "APPDATA",
    "LOCALAPPDATA",
    "PROGRAMDATA",
    "PROGRAMFILES",
    "PROGRAMFILES(X86)",
];
const ALLOWED_ENV_PREFIXES: &[&str] = &["LC_", "XDG_"];

/// Names are compared without case: Windows ignores it, and proxy variables
/// are commonly lowercase on Unix.
fn env_allowed(name: &OsStr) -> bool {
    let Some(name) = name.to_str() else {
        return false;
    };
    let name = name.to_ascii_uppercase();
    ALLOWED_ENV.contains(&name.as_str())
        || ALLOWED_ENV_PREFIXES
            .iter()
            .any(|prefix| name.starts_with(prefix))
}

/// A command for an agent program: no stdin, output captured, only the
/// allowed environment, started in `working_dir` so it never picks up a
/// project's config from wherever TeachFlow was launched. Start it with
/// `ProcessTree::spawn`.
pub(crate) fn agent_command(program: &Path, working_dir: &Path) -> Command {
    let mut command = Command::new(program);
    command
        .current_dir(working_dir)
        .env_clear()
        .envs(std::env::vars_os().filter(|(name, _)| env_allowed(name)))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(unix)]
    {
        // Its own process group, so the whole group can be killed.
        command.process_group(0);
    }
    #[cfg(windows)]
    {
        // CREATE_NO_WINDOW: no console window flashes up.
        command.creation_flags(0x0800_0000);
    }
    command
}

/// A running agent program and everything it started. Dropping it (the run
/// finished, timed out or was cancelled) kills what is still running and
/// waits for the program itself to be gone.
///
/// Not covered: a process that deliberately leaves the group (Unix `setsid`),
/// and on Windows one left behind after the program itself has exited.
pub(crate) struct ProcessTree {
    pub child: Child,
    #[cfg(unix)]
    group: Option<rustix::process::Pid>,
}

impl ProcessTree {
    pub fn spawn(command: &mut Command) -> std::io::Result<Self> {
        let child = command.spawn()?;
        Ok(Self {
            #[cfg(unix)]
            group: child
                .id()
                .and_then(|id| i32::try_from(id).ok())
                .and_then(rustix::process::Pid::from_raw),
            child,
        })
    }

    pub async fn wait(&mut self) -> std::io::Result<ExitStatus> {
        self.child.wait().await
    }

    #[cfg(unix)]
    fn kill(&mut self) {
        // The group outlives its leader while any member runs. When none is
        // left this fails, which is fine.
        if let Some(group) = self.group.take() {
            let _ = rustix::process::kill_process_group(group, rustix::process::Signal::KILL);
        }
    }

    #[cfg(windows)]
    fn kill(&mut self) {
        use std::os::windows::process::CommandExt;

        // Only while the program still runs: afterwards Windows may have given
        // its id to an unrelated process.
        if let (Ok(None), Some(id)) = (self.child.try_wait(), self.child.id()) {
            let system = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
            let _ = std::process::Command::new(Path::new(&system).join("System32\\taskkill.exe"))
                .args(["/T", "/F", "/PID", &id.to_string()])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .creation_flags(0x0800_0000)
                .status();
        }
        let _ = self.child.start_kill();
    }
}

impl Drop for ProcessTree {
    fn drop(&mut self) {
        self.kill();
        let deadline = Instant::now() + EXIT_WAIT;
        while matches!(self.child.try_wait(), Ok(None)) && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(5));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::AsyncReadExt;

    #[test]
    fn withholds_credentials_and_unknown_variables() {
        for name in [
            "OPENAI_API_KEY",
            "ANTHROPIC_API_KEY",
            "GEMINI_API_KEY",
            "AWS_SECRET_ACCESS_KEY",
            "GITHUB_TOKEN",
            "openai_api_key",
            "SSH_AUTH_SOCK",
            "MY_SCHOOL_PASSWORD",
            "PATH_TO_SECRET",
        ] {
            assert!(!env_allowed(OsStr::new(name)), "{name}");
        }
        for name in [
            "PATH",
            "Path",
            "HOME",
            "https_proxy",
            "LC_ALL",
            "XDG_RUNTIME_DIR",
            "SystemRoot",
        ] {
            assert!(env_allowed(OsStr::new(name)), "{name}");
        }
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn the_program_sees_only_the_allowed_environment() {
        // Cargo sets CARGO_MANIFEST_DIR for tests: it stands in for a secret.
        assert!(std::env::var_os("CARGO_MANIFEST_DIR").is_some());
        let output = agent_command(Path::new("/usr/bin/env"), &std::env::temp_dir())
            .output()
            .await
            .unwrap();
        let output = String::from_utf8(output.stdout).unwrap();
        assert!(output.lines().any(|line| line.starts_with("PATH=")));
        assert!(!output.contains("CARGO_"), "{output}");
    }

    /// A program that starts a second, long-running one. Both hold stdout, so
    /// reading it to the end only succeeds once both are gone.
    fn program_with_a_child() -> Command {
        let dir = std::env::temp_dir();
        if cfg!(windows) {
            let system = std::env::var("SystemRoot").unwrap();
            let mut command = agent_command(&Path::new(&system).join("System32\\cmd.exe"), &dir);
            command.args(["/C", "echo started& ping -n 60 127.0.0.1"]);
            command
        } else {
            let mut command = agent_command(Path::new("/bin/sh"), &dir);
            command.args(["-c", "sleep 60 & echo started; wait"]);
            command
        }
    }

    #[tokio::test]
    async fn dropping_it_kills_what_the_program_started() {
        let mut tree = ProcessTree::spawn(&mut program_with_a_child()).unwrap();
        let mut stdout = tree.child.stdout.take().unwrap();
        let mut start = [0u8; 7];
        stdout.read_exact(&mut start).await.unwrap();
        assert_eq!(&start, b"started");
        // Let Windows get from `echo` to starting `ping`.
        tokio::time::sleep(Duration::from_millis(500)).await;

        drop(tree);
        let mut rest = Vec::new();
        tokio::time::timeout(Duration::from_secs(10), stdout.read_to_end(&mut rest))
            .await
            .expect("the second program must be gone")
            .unwrap();
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn kills_leftovers_of_a_program_that_already_exited() {
        let mut command = agent_command(Path::new("/bin/sh"), &std::env::temp_dir());
        command.args(["-c", "sleep 60 & exit 0"]);
        let mut tree = ProcessTree::spawn(&mut command).unwrap();
        let mut stdout = tree.child.stdout.take().unwrap();
        assert!(tree.wait().await.unwrap().success());

        drop(tree);
        let mut rest = Vec::new();
        tokio::time::timeout(Duration::from_secs(10), stdout.read_to_end(&mut rest))
            .await
            .expect("the leftover must be gone")
            .unwrap();
    }
}
