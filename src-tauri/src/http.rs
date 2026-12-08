//! Shared blocking HTTP clients. Each `reqwest::blocking::Client` runs its own runtime thread, so
//! sites with the same plain setup share one built on first use, and set their own timeout per
//! request. A site with its own redirect rule, proxy or user agent keeps its own client.

use reqwest::blocking::Client;
use std::sync::OnceLock;

/// HTTPS only, user agent `LensUI/<version>`, reqwest's default redirects.
pub fn lens_https() -> Result<&'static Client, String> {
    static C: OnceLock<Option<Client>> = OnceLock::new();
    C.get_or_init(|| Client::builder().https_only(true).user_agent(concat!("LensUI/", env!("CARGO_PKG_VERSION"))).build().ok())
        .as_ref()
        .ok_or_else(|| "network unavailable".to_string())
}

/// HTTPS only, no user agent, reqwest's default redirects.
pub fn plain_https() -> Result<&'static Client, String> {
    static C: OnceLock<Option<Client>> = OnceLock::new();
    C.get_or_init(|| Client::builder().https_only(true).build().ok()).as_ref().ok_or_else(|| "network unavailable".to_string())
}
