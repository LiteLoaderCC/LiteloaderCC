//! The proxy that `loader/proxy.cjs` sends Claude's traffic through.
use super::settings::{self, data_root};
use serde::Serialize;
use std::{
    net::{TcpStream, ToSocketAddrs},
    path::Path,
    time::Duration,
};
use tauri::{AppHandle, Url};

const KEY: &str = "proxy";

#[derive(Serialize)]
pub(super) struct Proxy {
    address: Option<String>,
    /// Something accepts connections there. Only checked when saving.
    reachable: bool,
}

/// Accepts `2080`, `127.0.0.1:2080` or `http://127.0.0.1:2080`; blank turns the proxy off.
fn parse(input: &str) -> Result<Option<String>, String> {
    let input = input.trim();
    if input.is_empty() {
        return Ok(None);
    }
    let text = if input.bytes().all(|b| b.is_ascii_digit()) {
        format!("http://127.0.0.1:{input}")
    } else if input.contains("://") {
        input.to_owned()
    } else {
        format!("http://{input}")
    };
    let url = Url::parse(&text).map_err(|_| "代理地址无效，可以填写端口，例如 2080")?;
    if url.scheme() != "http" {
        return Err("只支持 HTTP 代理，混合端口可以直接填写端口号".into());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("不支持带用户名和密码的代理".into());
    }
    match (url.host_str(), url.port_or_known_default()) {
        (Some(host), Some(port)) if port != 0 => Ok(Some(format!("http://{host}:{port}"))),
        _ => Err("代理地址无效，可以填写端口，例如 2080".into()),
    }
}

fn is_reachable(address: &str) -> bool {
    let target = address.trim_start_matches("http://");
    target.to_socket_addrs().is_ok_and(|mut found| {
        found.any(|a| TcpStream::connect_timeout(&a, Duration::from_millis(800)).is_ok())
    })
}

fn read(root: &Path) -> Result<Option<String>, String> {
    match settings::load(root)?.get(KEY) {
        None => Ok(None),
        Some(value) => parse(value.as_str().ok_or("已保存的代理无效，请重新设置")?),
    }
}

#[tauri::command]
pub(super) async fn get_proxy(app: AppHandle) -> Result<Proxy, String> {
    Ok(Proxy { address: read(&data_root(&app)?)?, reachable: false })
}

#[tauri::command]
pub(super) async fn set_proxy(app: AppHandle, address: String) -> Result<Proxy, String> {
    let address = parse(&address)?;
    settings::save(&data_root(&app)?, KEY, address.as_deref())?;
    let reachable = address.as_deref().is_some_and(is_reachable);
    Ok(Proxy { address, reachable })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_ports_and_http_addresses_only() {
        for text in ["2080", " 127.0.0.1:2080 ", "http://127.0.0.1:2080/"] {
            assert_eq!(parse(text).unwrap().unwrap(), "http://127.0.0.1:2080");
        }
        assert_eq!(parse("[::1]:2080").unwrap().unwrap(), "http://[::1]:2080");
        assert_eq!(parse("proxy.lan").unwrap().unwrap(), "http://proxy.lan:80");
        assert_eq!(parse("  ").unwrap(), None);
        for text in ["0", "99999", "socks5://127.0.0.1:2080", "a:b@127.0.0.1:1", "http://", "a b"] {
            assert!(parse(text).is_err(), "{text}");
        }
    }

    #[test]
    fn saves_next_to_other_settings_and_checks_the_port() {
        let root = std::env::temp_dir().join(format!("llcc-proxy-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        settings::save(&root, "pluginHome", Some("/p")).unwrap();
        settings::save(&root, KEY, Some("http://127.0.0.1:2080")).unwrap();
        assert_eq!(read(&root).unwrap().unwrap(), "http://127.0.0.1:2080");
        settings::save(&root, KEY, None).unwrap();
        assert_eq!(read(&root).unwrap(), None);
        assert_eq!(settings::load(&root).unwrap()["pluginHome"], "/p");
        std::fs::remove_dir_all(&root).unwrap();

        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = format!("http://{}", server.local_addr().unwrap());
        assert!(is_reachable(&address));
        drop(server);
        assert!(!is_reachable(&address));
    }
}
