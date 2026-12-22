//! Agent CLIs TeachFlow can run headless: OpenAI Codex (`codex`) and Google
//! Antigravity (`agy`).
//!
//! TeachFlow launches the unmodified vendor programs. Each signs in through
//! its own flow (`codex login`, `agy` in a terminal); TeachFlow never reads,
//! stores or forwards their credentials or token files.

pub mod run;

use crate::db::agent_settings::AgentSettings;
use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

/// Time allowed for `--version` and sign-in status probes.
const PROBE_TIMEOUT: Duration = Duration::from_secs(3);
const MAX_VERSION_LENGTH: usize = 80;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AgentId {
    Codex,
    Agy,
}

impl AgentId {
    pub const ALL: [AgentId; 2] = [AgentId::Codex, AgentId::Agy];

    pub fn as_str(self) -> &'static str {
        match self {
            AgentId::Codex => "codex",
            AgentId::Agy => "agy",
        }
    }

    pub fn parse(id: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|agent| agent.as_str() == id)
    }

    /// The vendor's product name, in plain text.
    pub fn name(self) -> &'static str {
        match self {
            AgentId::Codex => "Codex",
            AgentId::Agy => "Antigravity",
        }
    }
}

/// Whether `path` is a regular file this user may execute (following links).
pub fn is_executable_file(path: &Path) -> bool {
    let Ok(metadata) = std::fs::metadata(path) else {
        return false;
    };
    if !metadata.is_file() {
        return false;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        metadata.permissions().mode() & 0o111 != 0
    }
    #[cfg(not(unix))]
    {
        true
    }
}

/// Where an agent's program was found.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Discovery {
    pub path: Option<PathBuf>,
    /// An npm `.cmd` shim (Windows) that was found but can't be run safely:
    /// launching it goes through `cmd.exe`, which re-parses the arguments.
    pub unsupported: Option<PathBuf>,
}

fn program_names(id: AgentId) -> Vec<String> {
    if cfg!(windows) {
        vec![format!("{}.exe", id.as_str())]
    } else {
        vec![id.as_str().to_owned()]
    }
}

fn shim_names(id: AgentId) -> Vec<String> {
    if cfg!(windows) {
        vec![format!("{}.cmd", id.as_str())]
    } else {
        Vec::new()
    }
}

/// Folders installers commonly use but that a GUI app's PATH may lack
/// (apps launched from a desktop menu don't read shell profiles).
fn known_install_dirs(id: AgentId) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if cfg!(windows) {
        if let Some(home) = dirs::home_dir() {
            dirs.push(home.join(".local").join("bin"));
        }
        if let Some(roaming) = dirs::data_dir() {
            dirs.push(roaming.join("npm"));
        }
        if let Some(local) = dirs::data_local_dir() {
            dirs.push(local.join("Programs").join(id.as_str()));
        }
    } else {
        let home = dirs::home_dir();
        if let Some(home) = &home {
            dirs.push(home.join(".local/bin"));
        }
        dirs.push(PathBuf::from("/usr/local/bin"));
        dirs.push(PathBuf::from("/opt/homebrew/bin"));
        if let Some(home) = &home {
            dirs.push(home.join(".npm-global/bin"));
            dirs.push(home.join(".bun/bin"));
        }
    }
    dirs
}

/// Finds an agent's program: the saved path override, then `PATH`, then the
/// known install folders. Only executable files count; relative `PATH`
/// entries are ignored so the current folder can never supply the program.
pub fn discover(id: AgentId, path_override: Option<&Path>) -> Discovery {
    discover_in(
        id,
        path_override,
        std::env::var_os("PATH"),
        known_install_dirs(id),
    )
}

fn discover_in(
    id: AgentId,
    path_override: Option<&Path>,
    path_var: Option<OsString>,
    known_dirs: Vec<PathBuf>,
) -> Discovery {
    if let Some(path) = path_override
        && path.is_absolute()
        && is_executable_file(path)
    {
        return Discovery {
            path: Some(path.to_path_buf()),
            unsupported: None,
        };
    }

    let mut search: Vec<PathBuf> = path_var
        .map(|value| std::env::split_paths(&value).collect())
        .unwrap_or_default();
    search.extend(known_dirs);

    let mut unsupported = None;
    for dir in search.iter().filter(|dir| dir.is_absolute()) {
        for name in program_names(id) {
            let candidate = dir.join(name);
            if is_executable_file(&candidate) {
                return Discovery {
                    path: Some(candidate),
                    unsupported: None,
                };
            }
        }
        if unsupported.is_none() {
            unsupported = shim_names(id)
                .into_iter()
                .map(|name| dir.join(name))
                .find(|candidate| candidate.is_file());
        }
    }
    Discovery {
        path: None,
        unsupported,
    }
}

/// What the AI Providers page shows for an agent.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentStatus {
    pub id: AgentId,
    pub installed: bool,
    /// The program that would run.
    pub path: Option<String>,
    pub version: Option<String>,
    /// `None` when it can't be told without running a prompt (agy).
    pub signed_in: Option<bool>,
    pub path_override: Option<String>,
    pub model: Option<String>,
    /// A program found but not supported (a Windows npm `.cmd` shim).
    pub unsupported_path: Option<String>,
}

/// A `tokio` command for an agent program: no stdin, output captured, killed
/// if dropped, started in the temp folder so it never picks up a project's
/// config from wherever TeachFlow was launched. The environment passes
/// through unchanged (the CLI needs `HOME` etc. to find its own sign-in).
pub(crate) fn agent_command(program: &Path, working_dir: &Path) -> tokio::process::Command {
    let mut command = tokio::process::Command::new(program);
    command
        .current_dir(working_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    {
        // CREATE_NO_WINDOW: no console window flashes up.
        command.creation_flags(0x0800_0000);
    }
    command
}

/// Runs a short probe. `None` if it can't start or exceeds the timeout.
pub(crate) async fn probe(program: &Path, args: &[&str]) -> Option<std::process::Output> {
    let mut command = agent_command(program, &std::env::temp_dir());
    command.args(args);
    tokio::time::timeout(PROBE_TIMEOUT, command.output())
        .await
        .ok()?
        .ok()
}

/// First non-empty line, without terminal colour codes or other control
/// characters, at most 80 characters.
fn version_line(output: &[u8]) -> Option<String> {
    let text = String::from_utf8_lossy(output);
    let line = text.lines().map(str::trim).find(|line| !line.is_empty())?;
    let mut clean = String::new();
    let mut chars = line.chars();
    while let Some(c) = chars.next() {
        if c == '\u{1b}' {
            // Skip an escape sequence such as `ESC [ 1 m`.
            if chars.next() == Some('[') {
                for c in chars.by_ref() {
                    if c.is_ascii_alphabetic() {
                        break;
                    }
                }
            }
        } else if !c.is_control() {
            clean.push(c);
        }
    }
    let clean: String = clean.trim().chars().take(MAX_VERSION_LENGTH).collect();
    (!clean.is_empty()).then_some(clean)
}

/// Whether the agent is signed in, if that can be asked without running a
/// prompt. Codex: `codex login status` exits 0 when signed in. agy has no
/// status command (its `--help` lists none), so it is unknown.
pub(crate) async fn signed_in(id: AgentId, program: &Path) -> Option<bool> {
    match id {
        AgentId::Codex => probe(program, &["login", "status"])
            .await
            .map(|output| output.status.success()),
        AgentId::Agy => None,
    }
}

/// Detects an agent and asks for its version and sign-in status.
pub async fn status(id: AgentId, settings: Option<AgentSettings>) -> AgentStatus {
    let path_override = settings.as_ref().and_then(|s| s.binary_path.clone());
    let model = settings.and_then(|s| s.model);
    let found = {
        let path_override = path_override.clone();
        tokio::task::spawn_blocking(move || discover(id, path_override.as_deref().map(Path::new)))
            .await
            .unwrap_or_default()
    };

    let (version, signed_in) = match &found.path {
        Some(program) => tokio::join!(
            async {
                probe(program, &["--version"])
                    .await
                    .and_then(|output| version_line(&output.stdout))
            },
            signed_in(id, program),
        ),
        None => (None, None),
    };

    AgentStatus {
        id,
        installed: found.path.is_some(),
        path: found.path.map(|p| p.to_string_lossy().into_owned()),
        version,
        signed_in,
        path_override,
        model,
        unsupported_path: found.unsupported.map(|p| p.to_string_lossy().into_owned()),
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// A fresh, empty temp folder for one test.
    pub(crate) fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "teachflow-{label}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[cfg(unix)]
    pub(crate) fn write_script(path: &Path, body: &str) {
        use std::os::unix::fs::PermissionsExt;
        std::fs::write(path, body).unwrap();
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).unwrap();
    }

    #[test]
    fn parses_agent_ids() {
        assert_eq!(AgentId::parse("codex"), Some(AgentId::Codex));
        assert_eq!(AgentId::parse("agy"), Some(AgentId::Agy));
        assert_eq!(AgentId::parse("claude"), None);
        assert_eq!(AgentId::parse("Codex"), None);
        assert_eq!(
            serde_json::to_value(AgentId::Agy).unwrap(),
            serde_json::json!("agy")
        );
    }

    #[test]
    fn version_line_is_short_and_clean() {
        assert_eq!(
            version_line(b"\n  codex-cli 0.80.0\nextra"),
            Some("codex-cli 0.80.0".into())
        );
        assert_eq!(
            version_line(b"\x1b[1m1.6.1\x1b[0m\x07"),
            Some("1.6.1".into())
        );
        assert_eq!(version_line(&[b'x'; 200]).unwrap().len(), 80);
        assert_eq!(version_line(b"  \n\n"), None);
    }

    /// Manual check on a real machine: `cargo test -- --ignored detect_installed`.
    #[tokio::test]
    #[ignore = "depends on the agents installed on this machine"]
    async fn detect_installed_agents() {
        for id in AgentId::ALL {
            println!("{:?}", status(id, None).await);
        }
    }

    #[cfg(unix)]
    mod unix {
        use super::super::*;
        use super::{temp_dir, write_script};

        #[test]
        fn finds_the_override_first_then_path_then_known_dirs() {
            let root = temp_dir("discover");
            let (a, b, c) = (root.join("a"), root.join("b"), root.join("c"));
            for dir in [&a, &b, &c] {
                std::fs::create_dir_all(dir).unwrap();
                write_script(&dir.join("codex"), "#!/bin/sh\n");
            }
            let path_var = std::env::join_paths([&b]).ok();
            let known = vec![c.clone()];

            let found = discover_in(
                AgentId::Codex,
                Some(&a.join("codex")),
                path_var.clone(),
                known.clone(),
            );
            assert_eq!(found.path, Some(a.join("codex")));

            let found = discover_in(AgentId::Codex, None, path_var.clone(), known.clone());
            assert_eq!(found.path, Some(b.join("codex")));

            let found = discover_in(AgentId::Codex, None, None, known.clone());
            assert_eq!(found.path, Some(c.join("codex")));

            // A stale override falls back to the search.
            let found = discover_in(AgentId::Codex, Some(&a.join("missing")), path_var, known);
            assert_eq!(found.path, Some(b.join("codex")));

            assert_eq!(
                discover_in(AgentId::Agy, None, None, vec![a, b, c]),
                Discovery::default()
            );
            std::fs::remove_dir_all(root).unwrap();
        }

        #[test]
        fn ignores_non_executable_files_and_relative_path_entries() {
            let root = temp_dir("discover-perm");
            std::fs::write(root.join("agy"), "not executable").unwrap();
            let found = discover_in(AgentId::Agy, None, None, vec![root.clone()]);
            assert_eq!(found.path, None);

            let found = discover_in(
                AgentId::Agy,
                None,
                Some(OsString::from(".:relative/bin")),
                Vec::new(),
            );
            assert_eq!(found.path, None);
            std::fs::remove_dir_all(root).unwrap();
        }

        #[tokio::test]
        async fn reports_version_and_codex_sign_in() {
            let root = temp_dir("status");
            let codex = root.join("codex");
            write_script(
                &codex,
                "#!/bin/sh\nif [ \"$1\" = --version ]; then echo 'codex-cli 9.9.9'; exit 0; fi\n\
                 if [ \"$1 $2\" = 'login status' ]; then echo 'Logged in using ChatGPT'; exit 0; fi\nexit 1\n",
            );
            let settings = AgentSettings {
                id: "codex".into(),
                binary_path: Some(codex.to_string_lossy().into_owned()),
                model: Some("gpt-5.2".into()),
                updated_at: "t".into(),
            };
            let found = status(AgentId::Codex, Some(settings)).await;
            assert!(found.installed);
            assert_eq!(found.version.as_deref(), Some("codex-cli 9.9.9"));
            assert_eq!(found.signed_in, Some(true));
            assert_eq!(found.model.as_deref(), Some("gpt-5.2"));
            assert_eq!(found.path, found.path_override);

            // Signed out: `login status` fails.
            write_script(
                &codex,
                "#!/bin/sh\nif [ \"$1\" = --version ]; then echo 'codex-cli 9.9.9'; exit 0; fi\nexit 1\n",
            );
            let settings = AgentSettings {
                id: "codex".into(),
                binary_path: Some(codex.to_string_lossy().into_owned()),
                model: None,
                updated_at: "t".into(),
            };
            assert_eq!(
                status(AgentId::Codex, Some(settings)).await.signed_in,
                Some(false)
            );
            std::fs::remove_dir_all(root).unwrap();
        }

        #[tokio::test]
        async fn agy_sign_in_is_unknown_and_slow_probes_time_out() {
            let root = temp_dir("status-agy");
            let agy = root.join("agy");
            write_script(&agy, "#!/bin/sh\nsleep 10\n");
            let settings = AgentSettings {
                id: "agy".into(),
                binary_path: Some(agy.to_string_lossy().into_owned()),
                model: None,
                updated_at: "t".into(),
            };
            let started = std::time::Instant::now();
            let found = status(AgentId::Agy, Some(settings)).await;
            assert!(started.elapsed() < Duration::from_secs(6));
            assert!(found.installed);
            assert_eq!(found.version, None);
            assert_eq!(found.signed_in, None);
            std::fs::remove_dir_all(root).unwrap();
        }
    }
}
