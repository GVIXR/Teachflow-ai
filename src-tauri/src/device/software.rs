use reqwest::Client;
use serde::Serialize;
use std::time::Duration;
use tokio::time::timeout;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase", tag = "status")]
pub enum ProbeStatus {
    Running,
    NotFound,
    Timeout,
    Error { message: String },
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalSoftware {
    pub ollama: ProbeStatus,
    pub lm_studio: ProbeStatus,
}

pub async fn detect() -> LocalSoftware {
    let (ollama, lm_studio) = tokio::join!(
        probe("http://127.0.0.1:11434/"),
        probe("http://127.0.0.1:1234/v1/models"),
    );
    LocalSoftware { ollama, lm_studio }
}

async fn probe(url: &str) -> ProbeStatus {
    let client = match Client::builder()
        .timeout(Duration::from_millis(1000))
        .connect_timeout(Duration::from_millis(500))
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return ProbeStatus::Error {
                message: e.to_string(),
            };
        }
    };

    let result = timeout(Duration::from_millis(1200), client.get(url).send()).await;

    match result {
        Err(_) => ProbeStatus::Timeout,
        Ok(Err(e)) => {
            if e.is_timeout() {
                ProbeStatus::Timeout
            } else if e.is_connect() {
                ProbeStatus::NotFound
            } else {
                ProbeStatus::Error {
                    message: e.to_string(),
                }
            }
        }
        Ok(Ok(_response)) => ProbeStatus::Running,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The frontend compares these names.
    #[test]
    fn statuses_have_the_names_the_frontend_reads() {
        let software = LocalSoftware {
            ollama: ProbeStatus::Running,
            lm_studio: ProbeStatus::NotFound,
        };
        assert_eq!(
            serde_json::to_value(software).unwrap(),
            serde_json::json!({
                "ollama": { "status": "running" },
                "lmStudio": { "status": "notFound" },
            })
        );
    }

    #[tokio::test]
    async fn closed_port_returns_not_found() {
        let status = probe("http://127.0.0.1:59999/").await;
        assert!(matches!(
            status,
            ProbeStatus::NotFound | ProbeStatus::Timeout
        ));
    }
}
