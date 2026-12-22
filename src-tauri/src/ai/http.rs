//! The one HTTP client used to reach AI providers, held as app state.
//!
//! Redirects are never followed: a provider that answers with a redirect could
//! otherwise send the request (and its API key header) to another host. Each
//! request sets its own total timeout; the client only bounds connecting.

use crate::error::{CommandError, ErrorCode};
use std::time::Duration;

/// Connecting to a provider must not take longer than this.
pub const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
/// A whole completion request to a cloud provider.
pub const CLOUD_COMPLETION_TIMEOUT: Duration = Duration::from_secs(90);
/// A whole completion request to a local server: models on modest hardware are slow.
pub const LOCAL_COMPLETION_TIMEOUT: Duration = Duration::from_secs(300);
/// Connection tests and model lists.
pub const TEST_TIMEOUT: Duration = Duration::from_secs(10);

/// Shared `reqwest::Client` (cheap to clone: an `Arc` inside).
#[derive(Clone)]
pub struct HttpClient(reqwest::Client);

impl HttpClient {
    pub fn new() -> Result<Self, CommandError> {
        reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .connect_timeout(CONNECT_TIMEOUT)
            .build()
            .map(Self)
            .map_err(|_| {
                CommandError::new(ErrorCode::Unexpected, "Failed to initialize HTTP client.")
            })
    }

    pub fn client(&self) -> &reqwest::Client {
        &self.0
    }
}

/// Total time allowed for one completion, by provider kind.
pub fn completion_timeout(kind: &str) -> Duration {
    if kind == "local" {
        LOCAL_COMPLETION_TIMEOUT
    } else {
        CLOUD_COMPLETION_TIMEOUT
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_providers_get_more_time_than_cloud_ones() {
        assert_eq!(completion_timeout("local"), Duration::from_secs(300));
        assert_eq!(completion_timeout("cloud"), Duration::from_secs(90));
        // Anything unexpected gets the shorter cloud limit.
        assert_eq!(completion_timeout("other"), Duration::from_secs(90));
    }

    #[tokio::test]
    async fn does_not_follow_redirects() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buffer = [0u8; 1024];
            let _ = socket.read(&mut buffer).await.unwrap();
            socket
                .write_all(
                    b"HTTP/1.1 302 Found\r\nLocation: http://example.invalid/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                )
                .await
                .unwrap();
        });

        let http = HttpClient::new().unwrap();
        let response = http
            .client()
            .get(format!("http://{address}/"))
            .timeout(TEST_TIMEOUT)
            .send()
            .await
            .unwrap();
        assert_eq!(response.status().as_u16(), 302);
        server.await.unwrap();
    }
}
