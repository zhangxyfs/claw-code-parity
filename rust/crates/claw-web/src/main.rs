mod server;
mod session;
mod ws;

use std::net::SocketAddr;
use tracing::info;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "claw_web=info,axum=info".into()),
        )
        .init();

    let port = std::env::var("CLAW_WEB_PORT")
        .ok()
        .and_then(|p| p.parse::<u16>().ok())
        .unwrap_or(8787);

    let addr = SocketAddr::from(([127, 0, 0, 1], port));

    let app = server::create_app();

    info!("启动 Claw Web 服务器: http://{}", addr);
    info!("浏览器将自动打开客户端界面");

    open_browser(&format!("http://{}", addr));

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("绑定服务器地址失败");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("服务器运行失败");
}

fn open_browser(url: &str) {
    let result = if cfg!(target_os = "windows") {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", url])
            .spawn()
    } else if cfg!(target_os = "macos") {
        std::process::Command::new("open").arg(url).spawn()
    } else {
        std::process::Command::new("xdg-open").arg(url).spawn()
    };

    if let Err(e) = result {
        tracing::warn!("无法自动打开浏览器: {}", e);
        println!("请手动打开浏览器访问: {}", url);
    }
}

async fn shutdown_signal() {
    tokio::signal::ctrl_c()
        .await
        .expect("监听关闭信号失败");
    info!("收到关闭信号，正在停止服务器...");
}
