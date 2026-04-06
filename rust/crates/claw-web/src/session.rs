use std::collections::VecDeque;
use std::sync::Arc;

use parking_lot::Mutex;
use runtime::{load_system_prompt, PermissionMode, Session};
use tokio::sync::Notify;

use crate::server::SessionStore;
use crate::ws::WsResponse;

const DEFAULT_MODEL: &str = "claude-sonnet-4-6";
const DEFAULT_DATE: &str = "2026-03-31";

pub struct WebSession {
    pub id: String,
    pub session: Session,
    pub model: String,
    pub permission_mode: PermissionMode,
    pub system_prompt: Vec<String>,
    pub message_history: Vec<ChatMessage>,
    pub response_queue: Arc<Mutex<VecDeque<WsResponse>>>,
    pub notify: Arc<Notify>,
    pub is_processing: bool,
    pub should_stop: bool,
}

#[derive(Debug, Clone)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
    pub timestamp: u64,
}

impl WebSession {
    pub fn new(id: &str) -> Self {
        let session = Session::new();
        let system_prompt = load_system_prompt(
            std::env::current_dir().unwrap_or_default(),
            DEFAULT_DATE,
            std::env::consts::OS,
            "unknown",
        )
        .unwrap_or_else(|_| vec!["You are a helpful coding assistant.".to_string()]);

        Self {
            id: id.to_string(),
            session,
            model: DEFAULT_MODEL.to_string(),
            permission_mode: PermissionMode::DangerFullAccess,
            system_prompt,
            message_history: Vec::new(),
            response_queue: Arc::new(Mutex::new(VecDeque::new())),
            notify: Arc::new(Notify::new()),
            is_processing: false,
            should_stop: false,
        }
    }

    pub fn push_response(sessions: &SessionStore, session_id: &str, response: WsResponse) {
        if let Some(session) = sessions.lock().get_mut(session_id) {
            session.response_queue.lock().push_back(response);
            session.notify.notify_one();
        }
    }

    pub fn push_immediate(sessions: &SessionStore, session_id: &str, response: WsResponse) {
        if let Some(session) = sessions.lock().get_mut(session_id) {
            session.response_queue.lock().push_back(response);
            session.notify.notify_one();
        }
    }

    pub async fn get_response(sessions: &SessionStore, session_id: &str) -> Option<WsResponse> {
        let notify = {
            let guard = sessions.lock();
            let session = guard.get(session_id)?;
            session.notify.clone()
        };

        loop {
            {
                let mut guard = sessions.lock();
                if let Some(session) = guard.get_mut(session_id) {
                    if let Some(response) = session.response_queue.lock().pop_front() {
                        return Some(response);
                    }
                } else {
                    return None;
                }
            }
            notify.notified().await;
        }
    }

    pub fn get_status_json(&self) -> serde_json::Value {
        serde_json::json!({
            "sessionId": self.id,
            "model": self.model,
            "permissionMode": self.permission_mode.as_str(),
            "messageCount": self.session.messages.len(),
            "chatHistory": self.message_history.iter().map(|m| {
                serde_json::json!({
                    "role": m.role,
                    "content": m.content,
                    "timestamp": m.timestamp,
                })
            }).collect::<Vec<_>>(),
        })
    }

    pub fn get_full_chat_history(
        sessions: &SessionStore,
        session_id: &str,
    ) -> Vec<serde_json::Value> {
        let guard = sessions.lock();
        guard.get(session_id).map_or_else(Vec::new, |session| {
            session
                .session
                .messages
                .iter()
                .map(|msg| {
                    let role = match msg.role {
                        runtime::MessageRole::System => "system",
                        runtime::MessageRole::User => "user",
                        runtime::MessageRole::Assistant => "assistant",
                        runtime::MessageRole::Tool => "tool",
                    };
                    let blocks: Vec<serde_json::Value> = msg
                        .blocks
                        .iter()
                        .map(|block| match block {
                            runtime::ContentBlock::Text { text } => {
                                serde_json::json!({ "type": "text", "text": text })
                            }
                            runtime::ContentBlock::ToolUse { id, name, input } => {
                                serde_json::json!({
                                    "type": "tool_use",
                                    "id": id,
                                    "name": name,
                                    "input": serde_json::from_str::<serde_json::Value>(input)
                                        .unwrap_or_else(|_| serde_json::json!({ "raw": input })),
                                })
                            }
                            runtime::ContentBlock::ToolResult {
                                tool_use_id,
                                tool_name,
                                output,
                                is_error,
                            } => {
                                serde_json::json!({
                                    "type": "tool_result",
                                    "tool_use_id": tool_use_id,
                                    "tool_name": tool_name,
                                    "output": output,
                                    "is_error": is_error,
                                })
                            }
                        })
                        .collect();
                    let mut obj = serde_json::json!({
                        "role": role,
                        "blocks": blocks,
                    });
                    if let Some(usage) = msg.usage {
                        obj["usage"] = serde_json::json!({
                            "input_tokens": usage.input_tokens,
                            "output_tokens": usage.output_tokens,
                            "cache_creation_input_tokens": usage.cache_creation_input_tokens,
                            "cache_read_input_tokens": usage.cache_read_input_tokens,
                        });
                    }
                    obj
                })
                .collect()
        })
    }

    pub fn push_chat_history(sessions: &SessionStore, session_id: &str) {
        let history = Self::get_full_chat_history(sessions, session_id);
        Self::push_response(
            sessions,
            session_id,
            WsResponse::ChatHistory { messages: history },
        );
    }
}
