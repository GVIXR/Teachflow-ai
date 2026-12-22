//! Small network helpers shared by provider validation and commands.

/// Whether `host` names this computer: `localhost`, `127.0.0.1` or `::1`.
/// IPv6 may be given with or without brackets; case is ignored.
pub fn is_loopback_host(host: &str) -> bool {
    let host = host
        .strip_prefix('[')
        .and_then(|inner| inner.strip_suffix(']'))
        .unwrap_or(host);
    host.eq_ignore_ascii_case("localhost") || host == "127.0.0.1" || host == "::1"
}

/// Whether `url` is an http(s) URL on this computer, without embedded
/// credentials.
pub fn is_loopback_url(url: &str) -> bool {
    let Ok(parsed) = reqwest::Url::parse(url) else {
        return false;
    };
    matches!(parsed.scheme(), "http" | "https")
        && parsed.username().is_empty()
        && parsed.password().is_none()
        && parsed.host_str().is_some_and(is_loopback_host)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_loopback_hosts_with_or_without_brackets() {
        for host in ["localhost", "LocalHost", "127.0.0.1", "::1", "[::1]"] {
            assert!(is_loopback_host(host), "{host}");
        }
        for host in [
            "",
            "example.com",
            "127.0.0.2",
            "[::2]",
            "0.0.0.0",
            "localhost.evil.com",
            "[::1",
        ] {
            assert!(!is_loopback_host(host), "{host}");
        }
    }

    #[test]
    fn accepts_loopback_urls() {
        for url in [
            "http://localhost:11434",
            "http://127.0.0.1:11434/",
            "http://[::1]:11434",
            "https://localhost/v1",
        ] {
            assert!(is_loopback_url(url), "{url}");
        }
    }

    #[test]
    fn rejects_remote_malformed_and_credentialed_urls() {
        for url in [
            "http://example.com:11434",
            "http://192.168.1.10:11434",
            "ftp://localhost/",
            "localhost:11434",
            "not a url",
            "http://user:pass@localhost:11434",
            "http://localhost.example.com",
        ] {
            assert!(!is_loopback_url(url), "{url}");
        }
    }
}
