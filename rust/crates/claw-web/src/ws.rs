use parking_lot::Mutex;
use runtime::{ContentBlock, ConversationMessage, PermissionMode, Session};
use serde::{Deserialize, Serialize};

use crate::server::SessionStore;
use crate::session::WebSession;

#[derive(Debug, Clone, Deserialize)]
pub struct ProviderConfig {
    pub name: String,
    pub api_key: String,
    pub base_url: String,
    pub api_format: String,
    pub model: String,
    pub project_path: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsRequest {
    ChatMessage {
        content: String,
        provider: Option<ProviderConfig>,
        system_prompt: Option<String>,
    },
    Stop,
    NewSession,
    GetStatus,
    SetModel {
        model: String,
    },
    SetPermissionMode {
        mode: String,
    },
    SetSystemPrompt {
        prompt: String,
    },
    ClearSession,
}

#[derive(Debug, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsResponse {
    SessionCreated {
        session_id: String,
    },
    Message {
        role: String,
        content: String,
    },
    StreamDelta {
        content: String,
    },
    StreamDone {
        content: String,
        usage: Option<serde_json::Value>,
    },
    StreamError {
        error: String,
    },
    Status {
        session_id: String,
        model: String,
        permission_mode: String,
        message_count: usize,
    },
    Error {
        error: String,
    },
    Info {
        message: String,
    },
}

impl WsResponse {
    pub fn error(message: &str) -> Self {
        Self::Error {
            error: message.to_string(),
        }
    }
}

pub fn handle_ws_message(sessions: &SessionStore, session_id: &str, request: WsRequest) {
    match request {
        WsRequest::ChatMessage { content, provider, system_prompt } => {
            handle_chat_message(sessions, session_id, &content, provider, system_prompt);
        }
        WsRequest::Stop => {
            handle_stop(sessions, session_id);
        }
        WsRequest::NewSession => {
            handle_new_session(sessions, session_id);
        }
        WsRequest::GetStatus => {
            handle_get_status(sessions, session_id);
        }
        WsRequest::SetModel { model } => {
            handle_set_model(sessions, session_id, &model);
        }
        WsRequest::SetPermissionMode { mode } => {
            handle_set_permission_mode(sessions, session_id, &mode);
        }
        WsRequest::SetSystemPrompt { prompt } => {
            handle_set_system_prompt(sessions, session_id, &prompt);
        }
        WsRequest::ClearSession => {
            handle_clear_session(sessions, session_id);
        }
    }
}

fn handle_chat_message(
    sessions: &SessionStore,
    session_id: &str,
    content: &str,
    provider: Option<ProviderConfig>,
    system_prompt: Option<String>,
) {
    let cloned_content = content.to_string();
    let sessions = sessions.clone();
    let session_id = session_id.to_string();

    tracing::info!("[WS] 收到用户消息，会话 ID: {}, 内容长度: {}", session_id, cloned_content.len());
    if let Some(ref p) = provider {
        tracing::info!("[WS] 提供商: {}, 模型: {}, 格式: {}, Base URL: {}", p.name, p.model, p.api_format, p.base_url);
    }

    std::thread::spawn(move || {
        tracing::info!("[WS] 线程已启动，会话 ID: {}", session_id);

        let result = (|| -> Result<(), String> {
            let mut guard = sessions.lock();
            let Some(session) = guard.get_mut(&session_id) else {
                tracing::error!("[WS] 会话不存在: {}", session_id);
                return Err("会话不存在".to_string());
            };

            if session.is_processing {
                drop(guard);
                WebSession::push_response(
                    &sessions,
                    &session_id,
                    WsResponse::Error {
                        error: "正在处理请求，请稍候...".to_string(),
                    },
                );
                return Err("正在处理中".to_string());
            }

            session.is_processing = true;
            let permission_mode = session.permission_mode;

            let model = provider.as_ref()
                .map(|p| p.model.clone())
                .filter(|m| !m.is_empty())
                .unwrap_or_else(|| session.model.clone());

            let system_prompt = system_prompt
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| session.system_prompt.join("\n\n"));
            let system_prompt_vec = vec![system_prompt];

            tracing::info!("[WS] 添加用户消息到会话...");
            session
                .session
                .push_user_text(&cloned_content)
                .map_err(|e| format!("添加消息失败: {}", e))?;

            let messages = session.session.messages.clone();
            drop(guard);

            tracing::info!(
                "[WS] 开始对话轮次，模型: {}, 消息数: {}, 系统提示长度: {}",
                model,
                messages.len(),
                system_prompt_vec[0].len()
            );

            run_conversation_turn(
                &sessions,
                &session_id,
                &model,
                &system_prompt_vec,
                messages,
                permission_mode,
                provider,
            )
        })();

        let mut guard = sessions.lock();
        if let Some(session) = guard.get_mut(&session_id) {
            session.is_processing = false;
        }

        match result {
            Ok(()) => {
                tracing::info!("[WS] 对话完成，会话 ID: {}", session_id);
            }
            Err(ref e) => {
                tracing::error!("[WS] 对话失败: {}", e);
                drop(guard);
                WebSession::push_response(
                    &sessions,
                    &session_id,
                    WsResponse::StreamError {
                        error: format!("对话失败: {}", e),
                    },
                );
            }
        }
    });
}

fn run_conversation_turn(
    sessions: &SessionStore,
    session_id: &str,
    _session_model: &str,
    system_prompt: &[String],
    messages: Vec<ConversationMessage>,
    _permission_mode: PermissionMode,
    provider: Option<ProviderConfig>,
) -> Result<(), String> {
    // Extract project_path before moving provider
    let project_path = provider.as_ref().and_then(|p| p.project_path.clone());

    let (api_key, base_url, api_format, model) = match provider {
        Some(p) => {
            if p.api_key.is_empty() {
                return Err(format!("提供商 '{}' 的 API 密钥未设置", p.name));
            }
            if p.model.is_empty() {
                return Err(format!("提供商 '{}' 的模型未设置", p.name));
            }
            (p.api_key, p.base_url, p.api_format, p.model)
        }
        None => {
            let key = std::env::var("ANTHROPIC_API_KEY")
                .or_else(|_| std::env::var("CLAUDE_API_KEY"))
                .map_err(|_| "未设置 ANTHROPIC_API_KEY 或 CLAUDE_API_KEY 环境变量".to_string())?;
            (key, "https://api.anthropic.com".to_string(), "anthropic".to_string(), _session_model.to_string())
        }
    };

    // 构建基础系统提示词
    let effective_system_prompt = system_prompt.to_vec();
    let base_prompt = if effective_system_prompt.is_empty() {
        "You are a helpful coding assistant.".to_string()
    } else {
        effective_system_prompt.join("\n\n")
    };

    // 如果提供了项目路径，读取目录结构并注入到系统提示词中
    let mut final_prompt = base_prompt;
    if let Some(ref proj_path) = project_path {
        if !proj_path.is_empty() {
            let structure = read_project_structure(proj_path, 3);
            if !structure.is_empty() {
                let header = format!("## 项目目录结构\n```\n{}\n```\n", structure);
                final_prompt = format!("{}\n\n{}", header, final_prompt);
            }
        }
    }
    let final_prompt_vec = vec![final_prompt];

    tracing::info!("[API] 密钥长度: {}, Base URL: {}, 格式: {}, 模型: {}", api_key.len(), base_url, api_format, model);
    tracing::info!("[API] 消息数: {}", messages.len());

    if messages.is_empty() {
        return Err("没有可发送的消息".to_string());
    }

    let runtime = tokio::runtime::Runtime::new()
        .map_err(|e| format!("创建运行时失败: {}", e))?;

    runtime.block_on(async {
        match api_format.as_str() {
            "openai-compatible" | "openai-responses" => {
                call_openai_compatible(
                    sessions, session_id, &api_key, &base_url, &model,
                    &final_prompt_vec, &messages,
                ).await
            }
            "anthropic" => {
                call_anthropic(
                    sessions, session_id, &api_key, &base_url, &model,
                    &final_prompt_vec, &messages,
                ).await
            }
            "google" => {
                call_google(
                    sessions, session_id, &api_key, &base_url, &model,
                    &final_prompt_vec, &messages,
                ).await
            }
            "bedrock" => {
                call_anthropic(
                    sessions, session_id, &api_key, &base_url, &model,
                    &final_prompt_vec, &messages,
                ).await
            }
            other => {
                tracing::warn!("[API] 未知接口格式: {}, 使用 Anthropic 格式", other);
                call_anthropic(
                    sessions, session_id, &api_key, &base_url, &model,
                    &final_prompt_vec, &messages,
                ).await
            }
        }
    })
}

async fn call_anthropic(
    sessions: &SessionStore,
    session_id: &str,
    api_key: &str,
    base_url: &str,
    model: &str,
    system_prompt: &[String],
    messages: &[ConversationMessage],
) -> Result<(), String> {
    use api::{AnthropicClient, AuthSource, ContentBlockDelta, InputContentBlock, InputMessage, MessageRequest, OutputContentBlock, StreamEvent, ToolResultContentBlock};

    tracing::info!("[API] 使用 Anthropic 格式调用...");
    let client = AnthropicClient::from_auth(AuthSource::ApiKey(api_key.to_string()))
        .with_base_url(base_url);

    let max_tokens = if model.contains("opus") { 32_000u32 } else { 64_000u32 };
    let converted = convert_messages(messages);
    let system_text = if system_prompt.is_empty() {
        "You are a helpful coding assistant.".to_string()
    } else {
        system_prompt.join("\n\n")
    };

    let message_request = MessageRequest {
        model: model.to_string(),
        max_tokens,
        messages: converted,
        system: Some(system_text),
        tools: None,
        tool_choice: None,
        stream: true,
    };

    let stream = client.stream_message(&message_request).await
        .map_err(|e| { tracing::error!("[API] 请求失败: {}", e); format!("API 请求失败: {}", e) })?;

    let mut wrapped_stream = api::MessageStream::Anthropic(stream);
    stream_anthropic_events(sessions, session_id, &mut wrapped_stream).await
}

async fn call_openai_compatible(
    sessions: &SessionStore,
    session_id: &str,
    api_key: &str,
    base_url: &str,
    model: &str,
    system_prompt: &[String],
    messages: &[ConversationMessage],
) -> Result<(), String> {
    use runtime::ContentBlock;
    use futures::StreamExt;

    tracing::info!("[API] 使用 OpenAI Compatible 格式调用...");

    let mut openai_messages: Vec<serde_json::Value> = Vec::new();

    if !system_prompt.is_empty() {
        openai_messages.push(serde_json::json!({
            "role": "system",
            "content": system_prompt.join("\n\n")
        }));
    }

    for msg in messages {
        for block in &msg.blocks {
            match block {
                ContentBlock::Text { text } => {
                    let role = match msg.role {
                        runtime::MessageRole::User => "user",
                        runtime::MessageRole::Assistant => "assistant",
                        runtime::MessageRole::Tool => "tool",
                        runtime::MessageRole::System => "system",
                    };
                    openai_messages.push(serde_json::json!({ "role": role, "content": text }));
                }
                ContentBlock::ToolUse { id, name, input } => {
                    openai_messages.push(serde_json::json!({
                        "role": "assistant",
                        "tool_calls": [{
                            "id": id, "type": "function",
                            "function": { "name": name, "arguments": input }
                        }]
                    }));
                }
                ContentBlock::ToolResult { tool_use_id, output, .. } => {
                    openai_messages.push(serde_json::json!({
                        "role": "tool",
                        "tool_call_id": tool_use_id,
                        "content": output
                    }));
                }
            }
        }
    }

    let endpoint = if base_url.ends_with('/') {
        format!("{}chat/completions", base_url)
    } else {
        format!("{}/chat/completions", base_url)
    };

    let body = serde_json::json!({
        "model": model,
        "messages": openai_messages,
        "stream": true,
        "max_tokens": 4096,
    });

    let max_retries = 10u32;
    let mut attempt = 0u32;

    loop {
        attempt += 1;

        let http_client = reqwest::Client::new();
        let response = http_client
            .post(&endpoint)
            .header("Authorization", format!("Bearer {}", api_key))
            .header("Content-Type", "application/json")
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("HTTP 请求失败: {}", e))?;

        let status = response.status();

        if status == reqwest::StatusCode::TOO_MANY_REQUESTS {
            if attempt < max_retries {
                let wait_secs = 2u64.pow(attempt.min(6));
                tracing::warn!(
                    "[API] 请求被限流 (429)，第 {} 次重试，等待 {} 秒...",
                    attempt, wait_secs
                );
                WebSession::push_response(
                    sessions, session_id,
                    WsResponse::Info {
                        message: format!("请求被限流，正在重试 ({}/{})...", attempt, max_retries),
                    },
                );
                tokio::time::sleep(std::time::Duration::from_secs(wait_secs)).await;
                continue;
            } else {
                return Err(format!("请求被限流，已重试 {} 次，请稍后重试", max_retries));
            }
        }

        if !status.is_success() {
            let error_text = response.text().await.unwrap_or_default();
            let user_msg = extract_user_friendly_error(&error_text, status);
            return Err(user_msg);
        }

        let mut stream = response.bytes_stream();
        let mut full_text = String::new();
        let mut buffer = String::new();
        let mut event_count = 0u32;

        while let Some(chunk_result) = stream.next().await {
            {
                let guard = sessions.lock();
                if let Some(sess) = guard.get(session_id) {
                    if sess.should_stop {
                        tracing::info!("[API] 请求被用户中止");
                        return Ok(());
                    }
                }
            }

            let chunk = chunk_result.map_err(|e| format!("读取流失败: {}", e))?;
            buffer.push_str(&String::from_utf8_lossy(&chunk));

            while let Some(pos) = buffer.find("\n\n") {
                let event = buffer[..pos].to_string();
                buffer = buffer[pos + 2..].to_string();

                for line in event.lines() {
                    if line.starts_with("data: ") {
                        let data = &line[6..];
                        if data == "[DONE]" {
                            tracing::info!("[API] 流结束 [DONE]");
                            WebSession::push_response(
                                sessions, session_id,
                                WsResponse::StreamDone { content: full_text.clone(), usage: None },
                            );
                            return Ok(());
                        }

                        event_count += 1;
                        if let Ok(json) = serde_json::from_str::<serde_json::Value>(data) {
                            if let Some(choices) = json.get("choices").and_then(|c| c.as_array()) {
                                for choice in choices {
                                    if let Some(delta) = choice.get("delta") {
                                        if let Some(content) = delta.get("content").and_then(|c| c.as_str()) {
                                            if !content.is_empty() {
                                                full_text.push_str(content);
                                                WebSession::push_response(
                                                    sessions, session_id,
                                                    WsResponse::StreamDelta { content: content.to_string() },
                                                );
                                            }
                                        }
                                    }
                                }
                            }
                            if let Some(usage) = json.get("usage") {
                                let usage_val = serde_json::json!({
                                    "input_tokens": usage.get("prompt_tokens").and_then(|v| v.as_u64()).unwrap_or(0),
                                    "output_tokens": usage.get("completion_tokens").and_then(|v| v.as_u64()).unwrap_or(0),
                                });
                                WebSession::push_response(
                                    sessions, session_id,
                                    WsResponse::StreamDone { content: full_text.clone(), usage: Some(usage_val) },
                                );
                            }
                        }
                    }
                }
            }
        }

        tracing::info!("[API] 完成 - 总事件: {}, 文本长度: {}", event_count, full_text.len());

        if !full_text.is_empty() {
            let mut guard = sessions.lock();
            if let Some(session) = guard.get_mut(session_id) {
                session.message_history.push(crate::session::ChatMessage {
                    role: "assistant".to_string(),
                    content: full_text.clone(),
                    timestamp: current_timestamp_ms(),
                });
            }
        }

        WebSession::push_response(
            sessions, session_id,
            WsResponse::StreamDone { content: full_text, usage: None },
        );
        return Ok(());
    }
}

async fn call_google(
    sessions: &SessionStore,
    session_id: &str,
    api_key: &str,
    base_url: &str,
    model: &str,
    system_prompt: &[String],
    messages: &[ConversationMessage],
) -> Result<(), String> {
    use runtime::ContentBlock;
    use futures::StreamExt;

    tracing::info!("[API] 使用 Google Gemini 格式调用...");

    let mut contents: Vec<serde_json::Value> = Vec::new();

    for msg in messages {
        let mut parts: Vec<serde_json::Value> = Vec::new();
        for block in &msg.blocks {
            if let ContentBlock::Text { text } = block {
                parts.push(serde_json::json!({ "text": text }));
            }
        }
        if !parts.is_empty() {
            let role = match msg.role {
                runtime::MessageRole::User => "user",
                runtime::MessageRole::Assistant => "model",
                _ => "user",
            };
            contents.push(serde_json::json!({ "role": role, "parts": parts }));
        }
    }

    let mut body = serde_json::json!({
        "contents": contents,
        "generationConfig": { "maxOutputTokens": 4096 }
    });

    if !system_prompt.is_empty() {
        body["systemInstruction"] = serde_json::json!({
            "parts": [{ "text": system_prompt.join("\n\n") }]
        });
    }

    let endpoint = if base_url.is_empty() || base_url == "https://generativelanguage.googleapis.com" {
        format!("https://generativelanguage.googleapis.com/v1beta/models/{}:streamGenerateContent?key={}&alt=sse", model, api_key)
    } else {
        format!("{}/models/{}:streamGenerateContent?key={}&alt=sse", base_url.trim_end_matches('/'), model, api_key)
    };

    let http_client = reqwest::Client::new();
    let response = http_client
        .post(&endpoint)
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("HTTP 请求失败: {}", e))?;

    let status = response.status();
    if !status.is_success() {
        let error_text = response.text().await.unwrap_or_default();
        return Err(format!("API 返回 {} : {}", status, error_text.chars().take(200).collect::<String>()));
    }

    let mut stream = response.bytes_stream();
    let mut full_text = String::new();
    let mut buffer = String::new();
    let mut event_count = 0u32;

    while let Some(chunk_result) = stream.next().await {
        {
            let guard = sessions.lock();
            if let Some(sess) = guard.get(session_id) {
                if sess.should_stop {
                    tracing::info!("[API] 请求被用户中止");
                    return Ok(());
                }
            }
        }

        let chunk = chunk_result.map_err(|e| format!("读取流失败: {}", e))?;
        buffer.push_str(&String::from_utf8_lossy(&chunk));

        while let Some(pos) = buffer.find("\n\n") {
            let event = buffer[..pos].to_string();
            buffer = buffer[pos + 2..].to_string();

            for line in event.lines() {
                if line.starts_with("data: ") {
                    let data = &line[6..];
                    event_count += 1;

                    if let Ok(json) = serde_json::from_str::<serde_json::Value>(data) {
                        if let Some(candidates) = json.get("candidates").and_then(|c| c.as_array()) {
                            for candidate in candidates {
                                if let Some(content) = candidate.get("content") {
                                    if let Some(parts) = content.get("parts").and_then(|p| p.as_array()) {
                                        for part in parts {
                                            if let Some(text) = part.get("text").and_then(|t| t.as_str()) {
                                                if !text.is_empty() {
                                                    full_text.push_str(text);
                                                    WebSession::push_response(
                                                        sessions, session_id,
                                                        WsResponse::StreamDelta { content: text.to_string() },
                                                    );
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    tracing::info!("[API] 完成 - 总事件: {}, 文本长度: {}", event_count, full_text.len());

    if !full_text.is_empty() {
        let mut guard = sessions.lock();
        if let Some(session) = guard.get_mut(session_id) {
            session.message_history.push(crate::session::ChatMessage {
                role: "assistant".to_string(),
                content: full_text.clone(),
                timestamp: current_timestamp_ms(),
            });
        }
    }

    WebSession::push_response(
        sessions, session_id,
        WsResponse::StreamDone { content: full_text, usage: None },
    );
    Ok(())
}

async fn stream_anthropic_events(
    sessions: &SessionStore,
    session_id: &str,
    stream: &mut api::MessageStream,
) -> Result<(), String> {
    use api::{ContentBlockDelta, OutputContentBlock, StreamEvent};

    tracing::info!("[API] 流已建立，开始读取...");

    let mut full_text = String::new();
    let mut usage = None;
    let mut pending_tool: Option<(String, String, String)> = None;
    let mut event_count = 0u32;

    loop {
        {
            let guard = sessions.lock();
            if let Some(sess) = guard.get(session_id) {
                if sess.should_stop {
                    tracing::info!("[API] 请求被用户中止");
                    return Ok(());
                }
            }
        }

        match stream.next_event().await {
            Ok(Some(event)) => {
                event_count += 1;
                if event_count % 20 == 0 {
                    tracing::info!("[API] 已处理 {} 事件，文本长度: {}", event_count, full_text.len());
                }

                match event {
                    StreamEvent::MessageStart(_) => { tracing::info!("[API] MessageStart"); }
                    StreamEvent::ContentBlockStart(start) => {
                        tracing::info!("[API] ContentBlockStart");
                        if let OutputContentBlock::ToolUse { name, id, .. } = start.content_block {
                            pending_tool = Some((id.clone(), name.clone(), String::new()));
                        }
                    }
                    StreamEvent::ContentBlockDelta(delta) => match delta.delta {
                        ContentBlockDelta::TextDelta { text } => {
                            full_text.push_str(&text);
                            WebSession::push_response(sessions, session_id, WsResponse::StreamDelta { content: text });
                        }
                        ContentBlockDelta::InputJsonDelta { partial_json } => {
                            if let Some((_, _, input)) = &mut pending_tool {
                                input.push_str(&partial_json);
                            }
                        }
                        _ => {}
                    },
                    StreamEvent::ContentBlockStop(_) => {
                        if let Some((_id, name, input)) = pending_tool.take() {
                            WebSession::push_response(sessions, session_id, WsResponse::Message {
                                role: "tool_use".to_string(),
                                content: format!("调用工具: {} ({})", name, input),
                            });
                        }
                    }
                    StreamEvent::MessageDelta(delta) => {
                        usage = Some(serde_json::json!({
                            "input_tokens": delta.usage.input_tokens,
                            "output_tokens": delta.usage.output_tokens,
                            "cache_creation_input_tokens": delta.usage.cache_creation_input_tokens,
                            "cache_read_input_tokens": delta.usage.cache_read_input_tokens,
                        }));
                    }
                    StreamEvent::MessageStop(_) => { tracing::info!("[API] MessageStop"); }
                }
            }
            Ok(None) => {
                tracing::info!("[API] 流结束 (None)");
                break;
            }
            Err(e) => {
                tracing::error!("[API] 流读取错误: {}", e);
                return Err(format!("读取流失败: {}", e));
            }
        }
    }

    tracing::info!("[API] 完成 - 总事件: {}, 文本长度: {}", event_count, full_text.len());

    if !full_text.is_empty() {
        let mut guard = sessions.lock();
        if let Some(session) = guard.get_mut(session_id) {
            session.message_history.push(crate::session::ChatMessage {
                role: "assistant".to_string(),
                content: full_text.clone(),
                timestamp: current_timestamp_ms(),
            });
        }
    }

    WebSession::push_response(sessions, session_id, WsResponse::StreamDone { content: full_text, usage });
    Ok(())
}

fn convert_messages(messages: &[ConversationMessage]) -> Vec<api::InputMessage> {
    messages
        .iter()
        .filter_map(|msg| {
            let blocks: Vec<api::InputContentBlock> = msg
                .blocks
                .iter()
                .filter_map(|block| match block {
                    ContentBlock::Text { text } => Some(api::InputContentBlock::Text { text: text.clone() }),
                    ContentBlock::ToolUse { id, name, input } => {
                        Some(api::InputContentBlock::ToolUse {
                            id: id.clone(), name: name.clone(),
                            input: serde_json::from_str(input).unwrap_or(serde_json::json!({})),
                        })
                    }
                    ContentBlock::ToolResult { tool_use_id, output, is_error, .. } => {
                        Some(api::InputContentBlock::ToolResult {
                            tool_use_id: tool_use_id.clone(),
                            content: vec![api::ToolResultContentBlock::Text { text: output.clone() }],
                            is_error: *is_error,
                        })
                    }
                })
                .collect();

            if blocks.is_empty() { return None; }

            let role = match msg.role {
                runtime::MessageRole::User => "user",
                runtime::MessageRole::Assistant => "assistant",
                runtime::MessageRole::Tool => "user",
                runtime::MessageRole::System => "user",
            }.to_string();

            Some(api::InputMessage { role, content: blocks })
        })
        .collect()
}

fn handle_stop(sessions: &SessionStore, session_id: &str) {
    let mut guard = sessions.lock();
    if let Some(session) = guard.get_mut(session_id) {
        session.should_stop = true;
        WebSession::push_response(sessions, session_id, WsResponse::Info { message: "请求已中止".to_string() });
    }
}

fn handle_new_session(sessions: &SessionStore, _session_id: &str) {
    WebSession::push_response(sessions, "", WsResponse::Info { message: "新会话功能：请刷新页面创建新会话".to_string() });
}

fn handle_get_status(sessions: &SessionStore, session_id: &str) {
    let guard = sessions.lock();
    if let Some(session) = guard.get(session_id) {
        WebSession::push_response(sessions, session_id, WsResponse::Status {
            session_id: session.id.clone(), model: session.model.clone(),
            permission_mode: session.permission_mode.as_str().to_string(),
            message_count: session.session.messages.len(),
        });
    } else {
        WebSession::push_response(sessions, session_id, WsResponse::Error { error: "会话不存在".to_string() });
    }
}

fn handle_set_model(sessions: &SessionStore, session_id: &str, model: &str) {
    let mut guard = sessions.lock();
    if let Some(session) = guard.get_mut(session_id) {
        session.model = model.to_string();
        WebSession::push_response(sessions, session_id, WsResponse::Info { message: format!("模型已切换为: {}", model) });
    }
}

fn handle_set_permission_mode(sessions: &SessionStore, session_id: &str, mode: &str) {
    let permission_mode = match mode {
        "read-only" => PermissionMode::ReadOnly,
        "workspace-write" => PermissionMode::WorkspaceWrite,
        "danger-full-access" => PermissionMode::DangerFullAccess,
        _ => {
            WebSession::push_response(sessions, session_id, WsResponse::Error { error: format!("不支持的权限模式: {}", mode) });
            return;
        }
    };
    let mut guard = sessions.lock();
    if let Some(session) = guard.get_mut(session_id) {
        session.permission_mode = permission_mode;
        WebSession::push_response(sessions, session_id, WsResponse::Info { message: format!("权限模式已切换为: {}", mode) });
    }
}

fn handle_set_system_prompt(sessions: &SessionStore, session_id: &str, prompt: &str) {
    let mut guard = sessions.lock();
    if let Some(session) = guard.get_mut(session_id) {
        session.system_prompt = vec![prompt.to_string()];
        WebSession::push_response(sessions, session_id, WsResponse::Info { message: "系统提示词已更新".to_string() });
    }
}

fn handle_clear_session(sessions: &SessionStore, session_id: &str) {
    let mut guard = sessions.lock();
    if let Some(session) = guard.get_mut(session_id) {
        session.session = Session::new();
        session.message_history.clear();
        WebSession::push_response(sessions, session_id, WsResponse::Info { message: "会话已清空".to_string() });
    }
}

fn current_timestamp_ms() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis() as u64
}

fn extract_user_friendly_error(error_text: &str, status: reqwest::StatusCode) -> String {
    if let Ok(json) = serde_json::from_str::<serde_json::Value>(error_text) {
        if let Some(msg) = json.get("error").and_then(|e| e.get("message")).and_then(|m| m.as_str()) {
            let clean_msg = if msg.len() > 200 {
                format!("{}...", &msg[..200])
            } else {
                msg.to_string()
            };
            return format!("API 返回 {} : {}", status, clean_msg);
        }
        if let Some(msg) = json.get("message").and_then(|m| m.as_str()) {
            return format!("API 返回 {} : {}", status, msg);
        }
    }
    let truncated = error_text.chars().take(200).collect::<String>();
    format!("API 返回 {} : {}", status, truncated)
}

fn read_project_structure(path: &str, max_depth: usize) -> String {
    use std::fs;
    use std::path::Path;

    let path = Path::new(path);
    if !path.exists() || !path.is_dir() {
        return String::new();
    }

    let mut result = String::new();

    fn build_tree(path: &Path, prefix: &str, depth: usize, max_depth: usize, result: &mut String) {
        if depth > max_depth {
            return;
        }
        if let Ok(entries) = fs::read_dir(path) {
            let mut entries: Vec<_> = entries.filter_map(|e| e.ok()).collect();
            entries.sort_by_key(|e| e.file_name());

            for (i, entry) in entries.iter().enumerate() {
                let is_last = i == entries.len() - 1;
                let connector = if is_last { "└── " } else { "├── " };
                let file_name = entry.file_name().to_string_lossy().to_string();

                if file_name == ".git" || file_name == "node_modules" || file_name == "target"
                    || file_name == ".idea" || file_name == ".vscode" || file_name == "dist"
                    || file_name == "build" || file_name == ".next" || file_name == "venv" {
                    continue;
                }

                result.push_str(&format!("{}{}{}\n", prefix, connector, file_name));

                if entry.path().is_dir() {
                    let extension = if is_last { "    " } else { "│   " };
                    build_tree(&entry.path(), &format!("{}{}", prefix, extension), depth + 1, max_depth, result);
                }
            }
        }
    }

    let root_name = path.file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "project".to_string());
    result.push_str(&format!("{}\n", root_name));
    build_tree(path, "", 0, max_depth, &mut result);
    result
}
