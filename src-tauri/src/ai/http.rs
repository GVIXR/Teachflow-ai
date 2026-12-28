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

/// Most bytes accepted in one provider response. A quiz is a few tens of KiB;
/// a broken or hostile server must not be able to fill the teacher's memory.
pub const MAX_BODY_BYTES: usize = 4 * 1024 * 1024;

/// Reads a response body up to `MAX_BODY_BYTES`. A connection lost midway is
/// reported through `map_transport`, not as an empty (invalid) answer.
pub async fn read_body(
    response: reqwest::Response,
    map_transport: fn(reqwest::Error) -> CommandError,
) -> Result<Vec<u8>, CommandError> {
    read_body_limited(response, map_transport, MAX_BODY_BYTES).await
}

async fn read_body_limited(
    mut response: reqwest::Response,
    map_transport: fn(reqwest::Error) -> CommandError,
    limit: usize,
) -> Result<Vec<u8>, CommandError> {
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(map_transport)? {
        if body.len() + chunk.len() > limit {
            return Err(CommandError::new(
                ErrorCode::InvalidOutput,
                "Provider response is too large.",
            ));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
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

    /// Serves one raw HTTP response and returns it as a `reqwest::Response`.
    async fn respond_with(raw: &'static [u8]) -> reqwest::Response {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};

        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut buffer = [0u8; 1024];
            let _ = socket.read(&mut buffer).await.unwrap();
            socket.write_all(raw).await.unwrap();
        });
        HttpClient::new()
            .unwrap()
            .client()
            .get(format!("http://{address}/"))
            .timeout(TEST_TIMEOUT)
            .send()
            .await
            .unwrap()
    }

    fn transport_error(_: reqwest::Error) -> CommandError {
        CommandError::new(ErrorCode::ProviderFailed, "Network error.")
    }

    #[tokio::test]
    async fn reads_a_body_up_to_the_limit() {
        let raw = b"HTTP/1.1 200 OK\r\nContent-Length: 5\r\nConnection: close\r\n\r\nhello";
        let body = read_body_limited(respond_with(raw).await, transport_error, 5).await;
        assert_eq!(body.unwrap(), b"hello");

        let error = read_body_limited(respond_with(raw).await, transport_error, 4)
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::InvalidOutput);
    }

    #[tokio::test]
    async fn a_connection_lost_midway_is_a_provider_error() {
        let raw = b"HTTP/1.1 200 OK\r\nContent-Length: 50\r\nConnection: close\r\n\r\nhello";
        let error = read_body(respond_with(raw).await, transport_error)
            .await
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::ProviderFailed);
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
