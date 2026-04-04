use std::collections::HashMap;
use std::sync::Arc;

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        State,
    },
    response::IntoResponse,
    routing::get,
    Router,
};
use futures::{SinkExt, StreamExt};
use parking_lot::Mutex;
use tower_http::services::ServeDir;
use uuid::Uuid;

use crate::session::WebSession;
use crate::ws::{handle_ws_message, WsRequest, WsResponse};

pub type SessionStore = Arc<Mutex<HashMap<String, WebSession>>>;

#[derive(Clone)]
pub struct AppState {
    pub sessions: SessionStore,
}

pub fn create_app() -> Router {
    let state = AppState {
        sessions: Arc::new(Mutex::new(HashMap::new())),
    };

    Router::new()
        .route("/ws", get(ws_handler))
        .route("/health", get(health_check))
        .nest_service("/", ServeDir::new(asset_dir()))
        .with_state(state)
}

fn asset_dir() -> std::path::PathBuf {
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    std::path::PathBuf::from(manifest_dir).join("assets")
}

async fn health_check() -> impl IntoResponse {
    "OK"
}

async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(|socket| handle_ws_connection(socket, state))
}

async fn handle_ws_connection(socket: WebSocket, state: AppState) {
    let (mut sender, mut receiver) = socket.split();
    let session_id = Uuid::new_v4().to_string();

    let session = WebSession::new(&session_id);
    state
        .sessions
        .lock()
        .insert(session_id.clone(), session);

    tracing::info!("WebSocket 连接已建立，会话 ID: {}", session_id);

    let sessions = state.sessions.clone();
    let sid = session_id.clone();

    let send_task = tokio::spawn(async move {
        while let Some(response) = WebSession::get_response(&sessions, &sid).await {
            let text = serde_json::to_string(&response).unwrap_or_default();
            if sender.send(Message::Text(text.into())).await.is_err() {
                break;
            }
        }
    });

    let sessions = state.sessions.clone();
    let sid_recv = session_id.clone();
    let recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = receiver.next().await {
            if let Message::Text(text) = msg {
                let request: Result<WsRequest, _> = serde_json::from_str(&text);
                match request {
                    Ok(req) => {
                        handle_ws_message(&sessions, &sid_recv, req);
                    }
                    Err(e) => {
                        tracing::warn!("解析 WebSocket 消息失败: {}", e);
                        let response = WsResponse::error(&format!("无效的消息格式: {}", e));
                        WebSession::push_immediate(&sessions, &sid_recv, response);
                    }
                }
            }
        }
    });

    tokio::select! {
        _ = send_task => {
            tracing::info!("发送任务结束，会话 ID: {}", session_id);
        }
        _ = recv_task => {
            tracing::info!("接收任务结束，会话 ID: {}", session_id);
        }
    }

    state.sessions.lock().remove(&session_id);
    tracing::info!("WebSocket 连接已关闭，会话 ID: {}", session_id);
}
