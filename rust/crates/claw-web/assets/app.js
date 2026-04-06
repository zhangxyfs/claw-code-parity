var API_FORMATS = [
    { value: 'openai-compatible', label: 'OpenAI Compatible' },
    { value: 'openai-responses', label: 'OpenAI Responses' },
    { value: 'anthropic', label: 'Anthropic' },
    { value: 'bedrock', label: 'Amazon Bedrock' },
    { value: 'google', label: 'Google (Gemini)' }
];

var THEMES = {
    dark: {
        name: '深色模式', icon: '🌙',
        colors: { '--bg-primary': '#1a1a2e', '--bg-secondary': '#16213e', '--bg-tertiary': '#0f3460', '--bg-input': '#1e2a4a', '--text-primary': '#e4e4e7', '--text-secondary': '#a1a1aa', '--text-muted': '#71717a', '--accent-primary': '#6366f1', '--accent-hover': '#818cf8', '--accent-danger': '#ef4444', '--accent-success': '#22c55e', '--border-color': '#27273a', '--user-bubble': '#2563eb', '--assistant-bubble': '#1e293b', '--tool-bubble': '#4a1d96' }
    },
    light: {
        name: '浅色模式', icon: '☀️',
        colors: { '--bg-primary': '#f8f9fa', '--bg-secondary': '#ffffff', '--bg-tertiary': '#e9ecef', '--bg-input': '#f1f3f5', '--text-primary': '#212529', '--text-secondary': '#6c757d', '--text-muted': '#adb5bd', '--accent-primary': '#4f46e5', '--accent-hover': '#6366f1', '--accent-danger': '#dc3545', '--accent-success': '#198754', '--border-color': '#dee2e6', '--user-bubble': '#4f46e5', '--assistant-bubble': '#f1f3f5', '--tool-bubble': '#7c3aed' }
    },
    nord: {
        name: '北欧模式', icon: '❄️',
        colors: { '--bg-primary': '#2e3440', '--bg-secondary': '#3b4252', '--bg-tertiary': '#434c5e', '--bg-input': '#4c566a', '--text-primary': '#eceff4', '--text-secondary': '#d8dee9', '--text-muted': '#a0aab4', '--accent-primary': '#88c0d0', '--accent-hover': '#8fbcbb', '--accent-danger': '#bf616a', '--accent-success': '#a3be8c', '--border-color': '#4c566a', '--user-bubble': '#5e81ac', '--assistant-bubble': '#3b4252', '--tool-bubble': '#b48ead' }
    },
    solarized: {
        name: '日蚀模式', icon: '🌅',
        colors: { '--bg-primary': '#002b36', '--bg-secondary': '#073642', '--bg-tertiary': '#586e75', '--bg-input': '#0a3d4a', '--text-primary': '#fdf6e3', '--text-secondary': '#93a1a1', '--text-muted': '#657b83', '--accent-primary': '#268bd2', '--accent-hover': '#2aa198', '--accent-danger': '#dc322f', '--accent-success': '#859900', '--border-color': '#073642', '--user-bubble': '#268bd2', '--assistant-bubble': '#073642', '--tool-bubble': '#6c71c4' }
    },
    github: {
        name: 'GitHub 模式', icon: '🐙',
        colors: { '--bg-primary': '#0d1117', '--bg-secondary': '#161b22', '--bg-tertiary': '#21262d', '--bg-input': '#1c2128', '--text-primary': '#c9d1d9', '--text-secondary': '#8b949e', '--text-muted': '#484f58', '--accent-primary': '#58a6ff', '--accent-hover': '#79b8ff', '--accent-danger': '#f85149', '--accent-success': '#3fb950', '--border-color': '#30363d', '--user-bubble': '#1f6feb', '--assistant-bubble': '#161b22', '--tool-bubble': '#8957e5' }
    }
};

var DEFAULT_PROVIDERS = [
    { name: 'Anthropic', apiKey: '', baseUrl: 'https://api.anthropic.com', apiFormat: 'anthropic', models: ['claude-sonnet-4-6', 'claude-opus-4-6', 'claude-haiku-4-5-20251213'] },
    { name: 'OpenAI', apiKey: '', baseUrl: 'https://api.openai.com/v1', apiFormat: 'openai-compatible', models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'] },
    { name: 'Google', apiKey: '', baseUrl: 'https://generativelanguage.googleapis.com', apiFormat: 'google', models: ['gemini-2.5-pro', 'gemini-2.0-flash'] }
];

function ClawWebClient() {
    this.ws = null;
    this.isProcessing = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.reconnectDelay = 1000;
    this.currentModel = '';
    this.providers = this.loadProviders();
    this.currentTheme = this.loadTheme();
    this.savedModel = this.loadSavedModel();
    this.totalTokens = this.loadTotalTokens();
    this.currentMessageCount = 0;
    this.projects = this.loadProjects();
    this.currentProjectId = this.loadCurrentProjectId();
    this.messageHistory = {};
    this.currentStreamingText = '';

    this.initElements();
    this.applyTheme(this.currentTheme);
    this.initEventListeners();
    this.connect();
    this.updateModelSelect();
    this.updateTokenDisplay();
    this.updateProjectDisplay();

    if (!this.currentProjectId || !this.projects.find(function(p) { return p.id === this.currentProjectId; }.bind(this))) {
        this.currentProjectId = this.createDefaultProject();
    }

    this.loadProjectMessages();
}

ClawWebClient.prototype.loadTheme = function() {
    try { return localStorage.getItem('claw_theme') || 'dark'; } catch (e) { return 'dark'; }
};
ClawWebClient.prototype.saveTheme = function(theme) {
    try { localStorage.setItem('claw_theme', theme); } catch (e) {}
};
ClawWebClient.prototype.loadSavedModel = function() {
    try { return localStorage.getItem('claw_model') || ''; } catch (e) { return ''; }
};
ClawWebClient.prototype.saveModel = function(model) {
    try { localStorage.setItem('claw_model', model); } catch (e) {}
};
ClawWebClient.prototype.loadTotalTokens = function() {
    try { return parseInt(localStorage.getItem('claw_total_tokens') || '0', 10); } catch (e) { return 0; }
};
ClawWebClient.prototype.addTokens = function(count) {
    this.totalTokens += count;
    try { localStorage.setItem('claw_total_tokens', String(this.totalTokens)); } catch (e) {}
    this.updateTokenDisplay();
};
ClawWebClient.prototype.resetTokens = function() {
    this.totalTokens = 0;
    try { localStorage.setItem('claw_total_tokens', '0'); } catch (e) {}
    this.updateTokenDisplay();
};
ClawWebClient.prototype.updateTokenDisplay = function() {
    if (this.tokenCountValue) {
        this.tokenCountValue.textContent = this.totalTokens > 0 ? this.totalTokens.toLocaleString() : '0';
    }
};
ClawWebClient.prototype.applyTheme = function(themeId) {
    var theme = THEMES[themeId];
    if (!theme) return;
    document.documentElement.setAttribute('data-theme', themeId);
    Object.keys(theme.colors).forEach(function(k) {
        document.documentElement.style.setProperty(k, theme.colors[k]);
    });
    this.currentTheme = themeId;
};
ClawWebClient.prototype.loadProviders = function() {
    try {
        var saved = localStorage.getItem('claw_providers');
        if (saved) {
            return JSON.parse(saved).map(function(p) {
                return {
                    name: p.name || '', apiKey: p.apiKey || '', baseUrl: p.baseUrl || '',
                    apiFormat: p.apiFormat || 'openai-compatible',
                    models: Array.isArray(p.models) ? p.models : ['']
                };
            });
        }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_PROVIDERS));
};
ClawWebClient.prototype.saveProviders = function() {
    try { localStorage.setItem('claw_providers', JSON.stringify(this.providers)); } catch (e) {}
};
ClawWebClient.prototype.loadSystemPrompt = function() {
    try { return localStorage.getItem('claw_system_prompt_' + this.currentProjectId) || ''; } catch (e) { return ''; }
};
ClawWebClient.prototype.saveSystemPrompt = function(prompt) {
    try { localStorage.setItem('claw_system_prompt_' + this.currentProjectId, prompt); } catch (e) {}
};
ClawWebClient.prototype.loadProjects = function() {
    try {
        var saved = localStorage.getItem('claw_projects');
        if (saved) return JSON.parse(saved);
    } catch (e) {}
    return [];
};
ClawWebClient.prototype.saveProjects = function() {
    try { localStorage.setItem('claw_projects', JSON.stringify(this.projects)); } catch (e) {}
};
ClawWebClient.prototype.loadCurrentProjectId = function() {
    try { return localStorage.getItem('claw_current_project') || ''; } catch (e) { return ''; }
};
ClawWebClient.prototype.saveCurrentProjectId = function(id) {
    try { localStorage.setItem('claw_current_project', id); } catch (e) {}
};
ClawWebClient.prototype.createDefaultProject = function() {
    var id = 'default';
    var project = { id: id, name: '默认项目', createdAt: Date.now(), updatedAt: Date.now() };
    if (!this.projects.find(function(p) { return p.id === id; })) {
        this.projects.unshift(project);
        this.saveProjects();
    }
    return id;
};

ClawWebClient.prototype.initElements = function() {
    this.chatMessages = document.getElementById('chat-messages');
    this.chatInput = document.getElementById('chat-input');
    this.sendBtn = document.getElementById('send-btn');
    this.modelSelect = document.getElementById('model-select');
    this.permissionSelect = document.getElementById('permission-select');
    this.clearSessionBtn = document.getElementById('clear-session-btn');
    this.configBtn = document.getElementById('config-btn');
    this.statusDot = document.getElementById('status-dot');
    this.statusText = document.getElementById('status-text');
    this.sessionIdValue = document.querySelector('#session-id .value');
    this.messageCountValue = document.querySelector('#message-count .value');
    this.tokenCountValue = document.querySelector('#token-count .value');
    this.projectBtn = document.getElementById('project-btn');
    this.projectNameEl = document.getElementById('project-name');
    this.configModal = document.getElementById('config-modal');
    this.modalCloseBtn = document.getElementById('modal-close-btn');
    this.modalCancelBtn = document.getElementById('modal-cancel-btn');
    this.modalSaveBtn = document.getElementById('modal-save-btn');
    this.providerList = document.getElementById('provider-list');
    this.addProviderBtn = document.getElementById('add-provider-btn');
    this.themeGrid = document.getElementById('theme-grid');
    this.projectModal = document.getElementById('project-modal');
    this.projectModalCloseBtn = document.getElementById('project-modal-close-btn');
    this.projectListEl = document.getElementById('project-list');
    this.selectFolderBtn = document.getElementById('select-folder-btn');
    this.folderModal = document.getElementById('folder-modal');
    this.folderModalCloseBtn = document.getElementById('folder-modal-close-btn');
    this.folderPathInput = document.getElementById('folder-path-input');
    this.browseFolderBtn = document.getElementById('browse-folder-btn');
    this.folderNameDisplay = document.getElementById('folder-name-display');
    this.folderCancelBtn = document.getElementById('folder-cancel-btn');
    this.folderConfirmBtn = document.getElementById('folder-confirm-btn');
};

ClawWebClient.prototype.initEventListeners = function() {
    var self = this;
    if (this.sendBtn) {
        this.sendBtn.addEventListener('click', function() {
            if (self.isProcessing) self.stopMessage();
            else self.sendMessage();
        });
    }
    if (this.chatInput) {
        this.chatInput.addEventListener('keydown', function(e) {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); self.sendMessage(); }
        });
        this.chatInput.addEventListener('input', function() { self.autoResizeInput(); });
    }
    if (this.modelSelect) {
        this.modelSelect.addEventListener('change', function() {
            self.saveModel(self.modelSelect.value);
            self.send({ type: 'set_model', model: self.modelSelect.value });
        });
    }
    if (this.permissionSelect) {
        this.permissionSelect.addEventListener('change', function() {
            self.send({ type: 'set_permission_mode', mode: self.permissionSelect.value });
        });
    }
    if (this.clearSessionBtn) {
        this.clearSessionBtn.addEventListener('click', function() {
            if (confirm('确定要清空当前会话吗？')) {
                self.resetTokens();
                self.currentMessageCount = 0;
                self.updateMessageCountDisplay();
                self.messageHistory[self.currentProjectId] = [];
                try { localStorage.removeItem('claw_messages_' + self.currentProjectId); } catch (e) {}
                self.renderChatMessages();
                self.send({ type: 'clear_session' });
            }
        });
    }
    if (this.configBtn) {
        this.configBtn.addEventListener('click', function() { self.openConfigModal(); });
    }
    if (this.modalCloseBtn) this.modalCloseBtn.addEventListener('click', function() { self.closeConfigModal(); });
    if (this.modalCancelBtn) this.modalCancelBtn.addEventListener('click', function() { self.closeConfigModal(); });
    if (this.modalSaveBtn) this.modalSaveBtn.addEventListener('click', function() { self.saveConfig(); });
    if (this.addProviderBtn) this.addProviderBtn.addEventListener('click', function() { self.addProvider(); });
    if (this.configModal) this.configModal.addEventListener('click', function(e) { if (e.target === self.configModal) self.closeConfigModal(); });

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            if (self.configModal && self.configModal.classList.contains('active')) self.closeConfigModal();
            if (self.projectModal && self.projectModal.classList.contains('active')) self.closeProjectModal();
            if (self.folderModal && self.folderModal.classList.contains('active')) self.closeFolderModal();
        }
    });

    document.querySelectorAll('.suggestion-btn').forEach(function(btn) {
        btn.addEventListener('click', function() {
            self.chatInput.value = btn.getAttribute('data-text');
            self.chatInput.focus();
            self.sendMessage();
        });
    });

    if (this.projectBtn) this.projectBtn.addEventListener('click', function() { self.openProjectModal(); });
    if (this.projectModalCloseBtn) this.projectModalCloseBtn.addEventListener('click', function() { self.closeProjectModal(); });
    if (this.projectModal) this.projectModal.addEventListener('click', function(e) { if (e.target === self.projectModal) self.closeProjectModal(); });

    if (this.selectFolderBtn) this.selectFolderBtn.addEventListener('click', function() { self.openFolderModal(); });
    if (this.folderModalCloseBtn) this.folderModalCloseBtn.addEventListener('click', function() { self.closeFolderModal(); });
    if (this.folderCancelBtn) this.folderCancelBtn.addEventListener('click', function() { self.closeFolderModal(); });
    if (this.browseFolderBtn) this.browseFolderBtn.addEventListener('click', function() { self.browseFolder(); });
    if (this.folderConfirmBtn) this.folderConfirmBtn.addEventListener('click', function() { self.confirmFolder(); });
    if (this.folderModal) this.folderModal.addEventListener('click', function(e) { if (e.target === self.folderModal) self.closeFolderModal(); });
};

ClawWebClient.prototype.connect = function() {
    var self = this;
    var protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    var wsUrl = protocol + '//' + window.location.host + '/ws';
    this.ws = new WebSocket(wsUrl);
    this.ws.onopen = function() { self.reconnectAttempts = 0; self.reconnectDelay = 1000; self.updateStatus(true); };
    this.ws.onmessage = function(e) {
        try { self.handleMessage(JSON.parse(e.data)); } catch (err) {}
    };
    this.ws.onclose = function() { self.updateStatus(false); self.scheduleReconnect(); };
    this.ws.onerror = function() { self.updateStatus(false); };
};

ClawWebClient.prototype.scheduleReconnect = function() {
    var self = this;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        this.statusText.textContent = '连接失败，请刷新页面';
        return;
    }
    this.reconnectAttempts++;
    var delay = Math.min(this.reconnectDelay * Math.pow(1.5, this.reconnectAttempts - 1), 30000);
    this.statusText.textContent = '重连中... (' + this.reconnectAttempts + '/' + this.maxReconnectAttempts + ')';
    setTimeout(function() { self.connect(); }, delay);
};

ClawWebClient.prototype.updateStatus = function(connected) {
    if (this.statusDot) this.statusDot.className = 'status-dot ' + (connected ? 'connected' : 'disconnected');
    if (this.statusText) this.statusText.textContent = connected ? '已连接' : '未连接';
};

ClawWebClient.prototype.send = function(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(data));
};

ClawWebClient.prototype.sendMessage = function() {
    var content = this.chatInput.value.trim();
    if (!content || this.isProcessing) return;

    var selectedModel = this.modelSelect.value;
    this.currentModel = selectedModel;
    var currentProject = this.projects.find(function(p) { return p.id === this.currentProjectId; }.bind(this));
    var projectPath = currentProject ? currentProject.path : '';

    var provider = null;
    for (var i = 0; i < this.providers.length; i++) {
        if (this.providers[i].models.indexOf(selectedModel) !== -1) {
            provider = { name: this.providers[i].name, api_key: this.providers[i].apiKey, base_url: this.providers[i].baseUrl, api_format: this.providers[i].apiFormat, model: selectedModel, project_path: projectPath };
            break;
        }
    }

    var now = new Date();
    var timeStr = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    this.isProcessing = true;
    this.sendBtn.disabled = false;
    this.sendBtn.classList.add('btn-stop');
    document.getElementById('icon-send').style.display = 'none';
    document.getElementById('icon-stop').style.display = 'block';

    this.addMessage('user', content, selectedModel, timeStr);
    this.currentMessageCount++;
    this.updateMessageCountDisplay();

    var systemPrompt = this.loadSystemPrompt();
    this.send({ type: 'chat_message', content: content, provider: provider, system_prompt: systemPrompt || null });
    this.chatInput.value = '';
    this.autoResizeInput();
    this.showTypingIndicator();
};

ClawWebClient.prototype.stopMessage = function() {
    if (!this.isProcessing) return;
    this.send({ type: 'stop' });
    this.isProcessing = false;
    this.sendBtn.disabled = false;
    this.sendBtn.classList.remove('btn-stop');
    document.getElementById('icon-send').style.display = 'block';
    document.getElementById('icon-stop').style.display = 'none';
    this.removeTypingIndicator();
    this.finalizeLastUserMessage('stopped');
    this.showToast('请求已中止', 'warning');
};

ClawWebClient.prototype.finalizeLastUserMessage = function(status) {
    var userMessages = this.chatMessages.querySelectorAll('.message.user');
    if (userMessages.length > 0) {
        var lastUserMsg = userMessages[userMessages.length - 1];
        var info = lastUserMsg.querySelector('.message-footer-info');
        if (info) {
            var modelEl = info.querySelector('.msg-model');
            if (modelEl) {
                var timeEl = info.querySelector('.msg-time');
                var timeText = timeEl ? timeEl.textContent : '';
                if (status === 'stopped') {
                    info.innerHTML = '<span class="msg-model">' + modelEl.textContent + ' (已中止)</span><span class="msg-dot">·</span><span class="msg-time">' + timeText + '</span>';
                } else if (status === 'error') {
                    info.innerHTML = '<span class="msg-model">' + modelEl.textContent + ' (错误)</span><span class="msg-dot">·</span><span class="msg-time">' + timeText + '</span>';
                }
            }
        }
    }
};

ClawWebClient.prototype.finalizeAssistantMessage = function() {
    var last = this.chatMessages.querySelector('.message.assistant:last-of-type');
    if (!last) return;
    var ct = last.querySelector('.message-content');
    var text = this.currentStreamingText || ct.textContent || ct.innerText;
    ct.innerHTML = this.formatMessage(text, false);
    this.currentStreamingText = '';
};

ClawWebClient.prototype.handleMessage = function(data) {
    switch (data.type) {
        case 'session_created':
            this.sessionIdValue.textContent = data.session_id;
            this.showToast('新会话已创建', 'success');
            break;
        case 'message':
            this.removeTypingIndicator();
            this.addMessage(data.role, data.content, this.currentModel, '');
            this.currentMessageCount++;
            this.updateMessageCountDisplay();
            break;
        case 'stream_delta':
            this.removeTypingIndicator();
            this.appendToAssistantMessage(data.content);
            break;
        case 'stream_done':
            this.isProcessing = false;
            this.sendBtn.disabled = false;
            this.sendBtn.classList.remove('btn-stop');
            document.getElementById('icon-send').style.display = 'block';
            document.getElementById('icon-stop').style.display = 'none';
            this.finalizeLastUserMessage('completed');
            this.finalizeAssistantMessage();
            if (data.usage) {
                var total = (data.usage.input_tokens || 0) + (data.usage.output_tokens || 0);
                this.addTokens(total);
                this.showToast('完成 - 消耗 ' + total.toLocaleString() + ' tokens', 'info');
            }
            this.saveCurrentProjectMessages();
            break;
        case 'chat_history':
            this.renderFullChatHistory(data.messages);
            break;
        case 'tool_summary':
            this.removeTypingIndicator();
            this.addToolSummaryMessage(data.text, data.details);
            break;
        case 'tool_call':
            this.removeTypingIndicator();
            this.addToolCallMessage(data.name, data.input);
            break;
        case 'tool_result':
            this.addToolResultMessage(data.name, data.output, data.is_error);
            break;
        case 'stream_error':
            this.isProcessing = false;
            this.sendBtn.disabled = false;
            this.sendBtn.classList.remove('btn-stop');
            document.getElementById('icon-send').style.display = 'block';
            document.getElementById('icon-stop').style.display = 'none';
            this.removeTypingIndicator();
            this.finalizeLastUserMessage('error');
            this.addMessage('assistant', '错误: ' + data.error, '', '');
            this.showToast(data.error, 'error');
            break;
        case 'status':
            this.sessionIdValue.textContent = data.session_id;
            this.currentMessageCount = data.message_count;
            this.updateMessageCountDisplay();
            break;
        case 'error':
            this.addMessage('assistant', '系统错误: ' + data.error, '', '');
            this.showToast(data.error, 'error');
            break;
        case 'info':
            this.showToast(data.message, 'info');
            break;
    }
};

ClawWebClient.prototype.updateMessageCountDisplay = function() {
    if (this.messageCountValue) this.messageCountValue.textContent = this.currentMessageCount;
};

ClawWebClient.prototype.showToast = function(msg, type) {
    if (!type) type = 'info';
    var c = document.getElementById('toast-container');
    if (!c) return;
    var t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.textContent = msg;
    c.appendChild(t);
    setTimeout(function() { if (t.parentNode) t.parentNode.removeChild(t); }, 3000);
};

ClawWebClient.prototype.addMessage = function(role, content, model, time) {
    var div = document.createElement('div');
    div.className = 'message ' + role;

    var contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    contentDiv.innerHTML = this.formatMessage(content);
    div.appendChild(contentDiv);

    var footer = document.createElement('div');
    footer.className = 'message-footer';

    var actions = document.createElement('div');
    actions.className = 'message-actions';
    actions.innerHTML = '<button class="btn-reset" title="重置到此节点"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg></button><button class="btn-copy" title="复制"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>';

    var info = document.createElement('div');
    info.className = 'message-footer-info';
    if (model && time) {
        info.innerHTML = '<span class="msg-model">' + model + '</span><span class="msg-dot">·</span><span class="msg-time">' + time + '</span>';
    } else {
        info.innerHTML = '<span class="msg-time">' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</span>';
    }

    if (role === 'assistant') {
        footer.appendChild(actions);
        footer.appendChild(info);
    } else {
        footer.appendChild(info);
        footer.appendChild(actions);
    }

    var self = this;
    actions.querySelector('.btn-reset').addEventListener('click', function() { self.resetToNode(div); });
    actions.querySelector('.btn-copy').addEventListener('click', function() {
        navigator.clipboard.writeText(content).then(function() { self.showToast('已复制', 'success'); });
    });

    div.appendChild(footer);
    this.chatMessages.appendChild(div);
    this.scrollToBottom();
};

ClawWebClient.prototype.resetToNode = function(messageEl) {
    if (!confirm('确定要重置到此节点吗？此节点之后的所有消息将被删除。')) return;
    var nextEl = messageEl.nextElementSibling;
    while (nextEl) { var toRemove = nextEl; nextEl = nextEl.nextElementSibling; toRemove.remove(); }
    this.saveCurrentProjectMessages();
    this.currentMessageCount = this.chatMessages.querySelectorAll('.message').length;
    this.updateMessageCountDisplay();
    this.showToast('已重置到此节点', 'success');
};

ClawWebClient.prototype.appendToAssistantMessage = function(content) {
    var last = this.chatMessages.querySelector('.message.assistant:last-of-type');
    if (!last) {
        this.currentStreamingText = '';
        this.addMessage('assistant', '', this.currentModel, '');
        last = this.chatMessages.querySelector('.message.assistant:last-of-type');
    }
    this.currentStreamingText += content;
    var ct = last.querySelector('.message-content');
    ct.innerHTML = this.formatMessage(this.currentStreamingText, true);
    this.scrollToBottom();
};

ClawWebClient.prototype.showTypingIndicator = function() {
    var div = document.createElement('div');
    div.className = 'message assistant typing'; div.id = 'typing-indicator';
    var av = document.createElement('div'); av.className = 'message-avatar'; av.textContent = '🦞';
    var ind = document.createElement('div'); ind.className = 'typing-indicator'; ind.innerHTML = '<span></span><span></span><span></span>';
    div.appendChild(av); div.appendChild(ind);
    this.chatMessages.appendChild(div); this.scrollToBottom();
};

ClawWebClient.prototype.removeTypingIndicator = function() { var el = document.getElementById('typing-indicator'); if (el) el.remove(); };

ClawWebClient.prototype.formatMessage = function(text, isStreaming) {
    if (isStreaming) {
        var f = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        f = f.replace(/`([^`]+)`/g, '<code>$1</code>');
        f = f.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        f = f.replace(/\*(.+?)\*/g, '<em>$1</em>');
        return f.replace(/\n/g, '<br>');
    }
    if (typeof markdownit !== 'undefined') {
        try {
            var md = markdownit({
                html: false,
                linkify: true,
                typographer: true,
                highlight: function(str, lang) {
                    if (lang && typeof hljs !== 'undefined' && hljs.getLanguage(lang)) {
                        try {
                            return '<pre><code class="hljs language-' + lang + '">' +
                                   hljs.highlight(str, { language: lang, ignoreIllegals: true }).value +
                                   '</code></pre>';
                        } catch (e) {}
                    }
                    return '<pre><code class="hljs">' +
                           (typeof hljs !== 'undefined' ? hljs.highlightAuto(str).value : str) +
                           '</code></pre>';
                }
            });
            return md.render(text);
        } catch (e) {}
    }
    var f = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    f = f.replace(/`([^`]+)`/g, '<code>$1</code>');
    f = f.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    f = f.replace(/\*(.+?)\*/g, '<em>$1</em>');
    return f.replace(/\n/g, '<br>');
};

ClawWebClient.prototype.autoResizeInput = function() { this.chatInput.style.height = 'auto'; this.chatInput.style.height = Math.min(this.chatInput.scrollHeight, 150) + 'px'; };
ClawWebClient.prototype.scrollToBottom = function() { this.chatMessages.scrollTop = this.chatMessages.scrollHeight; };

ClawWebClient.prototype.openConfigModal = function() {
    this.renderThemeGrid();
    this.renderProviderList();
    this.renderSystemPrompt();
    this.configModal.classList.add('active');
};
ClawWebClient.prototype.closeConfigModal = function() { this.configModal.classList.remove('active'); };

ClawWebClient.prototype.renderThemeGrid = function() {
    this.themeGrid.innerHTML = '';
    var self = this;
    Object.keys(THEMES).forEach(function(id) {
        var th = THEMES[id];
        var card = document.createElement('div');
        card.className = 'theme-card' + (id === self.currentTheme ? ' active' : '');
        var prev = document.createElement('div'); prev.className = 'theme-preview';
        prev.style.background = th.colors['--bg-primary']; prev.style.borderColor = th.colors['--border-color'];
        var d1 = document.createElement('div'); d1.className = 'theme-accent-dot'; d1.style.background = th.colors['--accent-primary'];
        var d2 = document.createElement('div'); d2.className = 'theme-accent-dot'; d2.style.background = th.colors['--accent-danger'];
        prev.appendChild(d1); prev.appendChild(d2);
        var nm = document.createElement('div'); nm.className = 'theme-name'; nm.textContent = th.icon + ' ' + th.name;
        card.appendChild(prev); card.appendChild(nm);
        card.addEventListener('click', function() { self.applyTheme(id); self.renderThemeGrid(); });
        self.themeGrid.appendChild(card);
    });
};

ClawWebClient.prototype.renderSystemPrompt = function() {
    var textarea = document.getElementById('system-prompt-input');
    if (textarea) textarea.value = this.loadSystemPrompt();
};

ClawWebClient.prototype.renderProviderList = function() {
    this.providerList.innerHTML = '';
    var self = this;
    this.providers.forEach(function(p, i) { self.providerList.appendChild(self.createProviderCard(p, i)); });
};

ClawWebClient.prototype.createProviderCard = function(p, idx) {
    var card = document.createElement('div'); card.className = 'provider-card';
    var hdr = document.createElement('div'); hdr.className = 'provider-card-header';
    var ni = document.createElement('input'); ni.type = 'text'; ni.className = 'provider-name-input'; ni.value = p.name; ni.placeholder = '厂商名称';
    var self = this;
    ni.addEventListener('change', function() { self.providers[idx].name = ni.value; });
    var db = document.createElement('button'); db.className = 'provider-delete-btn'; db.textContent = '×'; db.title = '删除厂商';
    db.addEventListener('click', function() { self.providers.splice(idx, 1); self.renderProviderList(); });
    hdr.appendChild(ni); hdr.appendChild(db);

    var akf = document.createElement('div'); akf.className = 'provider-field-row';
    var akl = document.createElement('span'); akl.className = 'field-label'; akl.textContent = 'API 密钥:';
    var aki = document.createElement('input'); aki.type = 'password'; aki.className = 'field-input'; aki.value = p.apiKey || ''; aki.placeholder = 'sk-...'; aki.autocomplete = 'off';
    aki.addEventListener('change', function() { self.providers[idx].apiKey = aki.value; });
    var tb = document.createElement('button'); tb.className = 'btn btn-small btn-toggle-key'; tb.textContent = '显示';
    tb.addEventListener('click', function() { var isP = aki.type === 'password'; aki.type = isP ? 'text' : 'password'; tb.textContent = isP ? '隐藏' : '显示'; });
    akf.appendChild(akl); akf.appendChild(aki); akf.appendChild(tb);

    var baf = document.createElement('div'); baf.className = 'provider-field-row';
    var bal = document.createElement('span'); bal.className = 'field-label'; bal.textContent = 'Base URL:';
    var bai = document.createElement('input'); bai.type = 'text'; bai.className = 'field-input'; bai.value = p.baseUrl || ''; bai.placeholder = 'https://api.example.com';
    bai.addEventListener('change', function() { self.providers[idx].baseUrl = bai.value; });
    baf.appendChild(bal); baf.appendChild(bai);

    var aff = document.createElement('div'); aff.className = 'provider-field-row';
    var afl = document.createElement('span'); afl.className = 'field-label'; afl.textContent = '接口格式:';
    var afs = document.createElement('select'); afs.className = 'field-input field-select';
    API_FORMATS.forEach(function(fmt) {
        var opt = document.createElement('option'); opt.value = fmt.value; opt.textContent = fmt.label;
        if (fmt.value === (p.apiFormat || 'openai-compatible')) opt.selected = true;
        afs.appendChild(opt);
    });
    afs.addEventListener('change', function() { self.providers[idx].apiFormat = afs.value; });
    aff.appendChild(afl); aff.appendChild(afs);

    var ml = document.createElement('div'); ml.className = 'model-list';
    p.models.forEach(function(m, mi) { ml.appendChild(self.createModelItem(m, idx, mi)); });
    var amb = document.createElement('button'); amb.className = 'add-model-btn'; amb.textContent = '+ 添加模型';
    amb.addEventListener('click', function() {
        self.providers[idx].models.push(''); self.renderProviderList();
        var cards = self.providerList.querySelectorAll('.provider-card');
        var tgt = cards[idx];
        if (tgt) { var its = tgt.querySelectorAll('.model-item'); if (its.length > 0) { var li = its[its.length - 1].querySelector('input'); if (li) li.focus(); } }
    });

    card.appendChild(hdr); card.appendChild(akf); card.appendChild(baf); card.appendChild(aff); card.appendChild(ml); card.appendChild(amb);
    return card;
};

ClawWebClient.prototype.createModelItem = function(m, pIdx, mIdx) {
    var item = document.createElement('div'); item.className = 'model-item';
    var lb = document.createElement('span'); lb.className = 'model-label'; lb.textContent = '模型' + (mIdx + 1) + ':';
    var inp = document.createElement('input'); inp.type = 'text'; inp.value = m; inp.placeholder = '模型名称';
    var self = this;
    inp.addEventListener('change', function() { self.providers[pIdx].models[mIdx] = inp.value; });
    var db = document.createElement('button'); db.className = 'model-delete'; db.textContent = '×'; db.title = '删除模型';
    db.addEventListener('click', function() { self.providers[pIdx].models.splice(mIdx, 1); self.renderProviderList(); });
    item.appendChild(lb); item.appendChild(inp); item.appendChild(db);
    return item;
};

ClawWebClient.prototype.addProvider = function() {
    this.providers.push({ name: '', apiKey: '', baseUrl: '', apiFormat: 'openai-compatible', models: [''] });
    this.renderProviderList();
    var cards = this.providerList.querySelectorAll('.provider-card');
    if (cards.length > 0) { var ni = cards[cards.length - 1].querySelector('.provider-name-input'); if (ni) ni.focus(); }
};

ClawWebClient.prototype.saveConfig = function() {
    this.providers = this.providers.filter(function(p) { return p.name.trim() !== ''; });
    this.providers.forEach(function(p) { p.models = p.models.filter(function(m) { return m.trim() !== ''; }); });
    this.saveProviders();
    this.saveTheme(this.currentTheme);
    var sysPrompt = document.getElementById('system-prompt-input');
    if (sysPrompt) this.saveSystemPrompt(sysPrompt.value);
    this.updateModelSelect();
    this.closeConfigModal();
    this.showToast('配置已保存', 'success');
};

ClawWebClient.prototype.updateModelSelect = function() {
    if (!this.modelSelect) return;
    this.modelSelect.innerHTML = '';
    var self = this;
    this.providers.forEach(function(p) {
        p.models.forEach(function(m) {
            if (m.trim()) {
                var opt = document.createElement('option');
                opt.value = m.trim(); opt.textContent = p.name + ' - ' + m.trim();
                self.modelSelect.appendChild(opt);
            }
        });
    });
    if (this.savedModel && this.modelSelect.querySelector('option[value="' + this.savedModel + '"]')) {
        this.modelSelect.value = this.savedModel;
    }
};

ClawWebClient.prototype.updateProjectDisplay = function() {
    var project = this.projects.find(function(p) { return p.id === this.currentProjectId; }.bind(this));
    if (this.projectNameEl) this.projectNameEl.textContent = project ? project.name : '默认项目';
};

ClawWebClient.prototype.openProjectModal = function() { this.renderProjectList(); this.projectModal.classList.add('active'); };
ClawWebClient.prototype.closeProjectModal = function() { this.projectModal.classList.remove('active'); };

ClawWebClient.prototype.renderProjectList = function() {
    this.projectListEl.innerHTML = '';
    var sorted = this.projects.slice().sort(function(a, b) { return b.updatedAt - a.updatedAt; });
    var self = this;
    sorted.forEach(function(project) {
        var item = document.createElement('div');
        item.className = 'project-item' + (project.id === self.currentProjectId ? ' active' : '');
        var icon = document.createElement('span'); icon.className = 'project-item-icon'; icon.textContent = '📁';
        var info = document.createElement('div'); info.className = 'project-item-info';
        var name = document.createElement('div'); name.className = 'project-item-name'; name.textContent = project.name;
        var time = document.createElement('div'); time.className = 'project-item-time'; time.textContent = self.formatTime(project.updatedAt);
        info.appendChild(name); info.appendChild(time);
        if (project.path) { var path = document.createElement('div'); path.className = 'project-item-path'; path.textContent = project.path; path.title = project.path; info.appendChild(path); }
        item.appendChild(icon); item.appendChild(info);
        if (project.id !== self.currentProjectId) item.addEventListener('click', function() { self.switchProject(project.id); });
        var actions = document.createElement('div'); actions.className = 'project-item-actions';
        if (project.id !== 'default') {
            var delBtn = document.createElement('button'); delBtn.textContent = '×'; delBtn.title = '删除项目';
            delBtn.addEventListener('click', function(e) { e.stopPropagation(); self.deleteProject(project.id); });
            actions.appendChild(delBtn);
        }
        item.appendChild(actions);
        self.projectListEl.appendChild(item);
    });
};

ClawWebClient.prototype.formatTime = function(timestamp) {
    var date = new Date(timestamp);
    var now = new Date();
    var diff = now - date;
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
    if (diff < 604800000) return Math.floor(diff / 86400000) + ' 天前';
    return date.toLocaleDateString('zh-CN');
};

ClawWebClient.prototype.switchProject = function(projectId) {
    this.saveCurrentProjectMessages();
    this.currentProjectId = projectId;
    this.saveCurrentProjectId(projectId);
    this.updateProjectDisplay();
    this.loadProjectMessages();
    this.closeProjectModal();
    this.showToast('已切换到项目', 'success');
};

ClawWebClient.prototype.openFolderModal = function() {
    this.folderPathInput.value = '';
    this.folderNameDisplay.textContent = '';
    this.folderNameDisplay.classList.remove('visible');
    this.folderModal.classList.add('active');
};
ClawWebClient.prototype.closeFolderModal = function() { this.folderModal.classList.remove('active'); };

ClawWebClient.prototype.browseFolder = function() {
    var self = this;
    if ('showDirectoryPicker' in window) {
        window.showDirectoryPicker().then(function(handle) {
            self.folderPathInput.value = handle.name;
            self.folderNameDisplay.textContent = '📁 ' + handle.name;
            self.folderNameDisplay.classList.add('visible');
        }).catch(function(e) {
            if (e.name !== 'AbortError') self.showToast('选择文件夹失败: ' + e.message, 'error');
        });
    } else {
        self.showToast('当前浏览器不支持文件夹选择，请手动输入路径', 'warning');
        self.folderPathInput.removeAttribute('readonly');
        self.folderPathInput.placeholder = '请输入文件夹路径...';
        self.folderPathInput.focus();
    }
};

ClawWebClient.prototype.confirmFolder = function() {
    var path = this.folderPathInput.value.trim();
    if (!path) { this.showToast('请选择或输入文件夹路径', 'warning'); return; }
    var folderName = path.split(/[\\/]/).filter(Boolean).pop() || path;
    var id = 'folder_' + Date.now();
    var project = { id: id, name: folderName, path: path, createdAt: Date.now(), updatedAt: Date.now() };
    this.projects.unshift(project);
    this.saveProjects();
    this.saveCurrentProjectMessages();
    this.currentProjectId = id;
    this.saveCurrentProjectId(id);
    this.updateProjectDisplay();
    this.messageHistory[id] = [];
    this.renderChatMessages();
    this.currentMessageCount = 0;
    this.updateMessageCountDisplay();
    this.closeFolderModal();
    this.closeProjectModal();
    this.showToast('项目文件夹已选择: ' + folderName, 'success');
};

ClawWebClient.prototype.deleteProject = function(projectId) {
    if (projectId === 'default') { this.showToast('默认项目不能删除', 'warning'); return; }
    if (!confirm('确定要删除此项目吗？所有消息记录将被清除。')) return;
    this.projects = this.projects.filter(function(p) { return p.id !== projectId; });
    this.saveProjects();
    delete this.messageHistory[projectId];
    try { localStorage.removeItem('claw_messages_' + projectId); } catch (e) {}
    if (this.currentProjectId === projectId) {
        this.currentProjectId = 'default';
        this.saveCurrentProjectId('default');
        this.updateProjectDisplay();
        this.loadProjectMessages();
    }
    this.renderProjectList();
    this.showToast('项目已删除', 'info');
};

ClawWebClient.prototype.saveCurrentProjectMessages = function() {
    var messages = [];
    var self = this;
    this.chatMessages.querySelectorAll('.message').forEach(function(el) {
        var role = el.classList.contains('user') ? 'user' : el.classList.contains('tool_use') ? 'tool_use' : 'assistant';
        var content = el.querySelector('.message-content');
        if (content) messages.push({ role: role, content: content.innerHTML });
    });
    this.messageHistory[this.currentProjectId] = messages;
    try { localStorage.setItem('claw_messages_' + this.currentProjectId, JSON.stringify(messages)); } catch (e) {}
    var project = this.projects.find(function(p) { return p.id === self.currentProjectId; });
    if (project) { project.updatedAt = Date.now(); this.saveProjects(); }
};

ClawWebClient.prototype.loadProjectMessages = function() {
    var saved = this.messageHistory[this.currentProjectId];
    if (saved && saved.length > 0) { this.renderSavedMessages(saved); }
    else {
        try {
            var raw = localStorage.getItem('claw_messages_' + this.currentProjectId);
            if (raw) { var messages = JSON.parse(raw); this.messageHistory[this.currentProjectId] = messages; this.renderSavedMessages(messages); }
            else this.renderChatMessages();
        } catch (e) { this.renderChatMessages(); }
    }
    this.currentMessageCount = this.chatMessages.querySelectorAll('.message').length;
    this.updateMessageCountDisplay();
};

ClawWebClient.prototype.renderSavedMessages = function(messages) {
    this.chatMessages.innerHTML = '';
    var self = this;
    messages.forEach(function(msg) {
        var div = document.createElement('div'); div.className = 'message ' + msg.role;
        var ct = document.createElement('div'); ct.className = 'message-content'; ct.innerHTML = msg.content;
        div.appendChild(ct);
        self.chatMessages.appendChild(div);
    });
    this.scrollToBottom();
};

ClawWebClient.prototype.renderChatMessages = function() {
    this.chatMessages.innerHTML = '';
    var welcome = document.createElement('div'); welcome.className = 'welcome-message';
    welcome.innerHTML = '<h2>欢迎使用 Claw Web</h2><p>AI 编程助手已就绪，请输入您的问题或任务。</p><div class="suggestions"><button class="suggestion-btn" data-text="解释一下这个项目的结构">📁 解释项目结构</button><button class="suggestion-btn" data-text="帮我写一个 Rust 函数">🦀 编写 Rust 代码</button><button class="suggestion-btn" data-text="审查当前代码的安全问题">🔒 安全审查</button></div>';
    this.chatMessages.appendChild(welcome);
    var self = this;
    document.querySelectorAll('.suggestion-btn').forEach(function(btn) {
        btn.addEventListener('click', function() { self.chatInput.value = btn.getAttribute('data-text'); self.chatInput.focus(); self.sendMessage(); });
    });
};

ClawWebClient.prototype.renderFullChatHistory = function(messages) {
    this.chatMessages.innerHTML = '';
    var self = this;
    messages.forEach(function(msg) {
        if (msg.role === 'user') {
            var textBlocks = msg.blocks.filter(function(b) { return b.type === 'text'; });
            textBlocks.forEach(function(block) {
                self.addMessage('user', block.text, self.currentModel, '');
            });
        } else if (msg.role === 'assistant') {
            self.renderAssistantMessage(msg);
        } else if (msg.role === 'tool') {
            self.renderToolResultMessage(msg);
        }
    });
    this.currentMessageCount = this.chatMessages.querySelectorAll('.message').length;
    this.updateMessageCountDisplay();
    this.scrollToBottom();
};

ClawWebClient.prototype.renderAssistantMessage = function(msg) {
    var self = this;
    var textContent = '';
    msg.blocks.forEach(function(block) {
        if (block.type === 'text') {
            textContent += block.text;
        }
    });

    var div = document.createElement('div');
    div.className = 'message assistant';

    var contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    contentDiv.innerHTML = this.formatMessage(textContent);
    div.appendChild(contentDiv);

    var toolBlocks = msg.blocks.filter(function(b) { return b.type === 'tool_use'; });
    toolBlocks.forEach(function(tb) {
        var toolDiv = document.createElement('div');
        toolDiv.className = 'tool-call-block';
        var header = document.createElement('div');
        header.className = 'tool-call-header';
        header.innerHTML = '<span class="tool-call-icon">🔧</span><span class="tool-call-name">' + self.escapeHtml(tb.name) + '</span>';
        toolDiv.appendChild(header);
        if (tb.input && typeof tb.input === 'object') {
            var pre = document.createElement('pre');
            pre.className = 'tool-call-input';
            pre.textContent = JSON.stringify(tb.input, null, 2);
            toolDiv.appendChild(pre);
        }
        contentDiv.parentNode.insertBefore(toolDiv, contentDiv.nextSibling);
    });

    var footer = document.createElement('div');
    footer.className = 'message-footer';
    var actions = document.createElement('div');
    actions.className = 'message-actions';
    actions.innerHTML = '<button class="btn-reset" title="重置到此节点"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg></button><button class="btn-copy" title="复制"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>';
    var info = document.createElement('div');
    info.className = 'message-footer-info';
    info.innerHTML = '<span class="msg-time">' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</span>';
    footer.appendChild(actions);
    footer.appendChild(info);
    div.appendChild(footer);

    var contentText = textContent;
    actions.querySelector('.btn-copy').addEventListener('click', function() {
        navigator.clipboard.writeText(contentText).then(function() { self.showToast('已复制', 'success'); });
    });
    actions.querySelector('.btn-reset').addEventListener('click', function() { self.resetToNode(div); });

    this.chatMessages.appendChild(div);
};

ClawWebClient.prototype.renderToolResultMessage = function(msg) {
    var self = this;
    msg.blocks.forEach(function(block) {
        if (block.type !== 'tool_result') return;

        var div = document.createElement('div');
        div.className = 'message tool_result';

        var contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';

        var header = document.createElement('div');
        header.className = 'tool-result-header';
        header.innerHTML = '<span class="tool-result-icon">' + (block.is_error ? '❌' : '✅') + '</span><span class="tool-result-name">' + self.escapeHtml(block.tool_name || '') + '</span>';
        contentDiv.appendChild(header);

        var outputPre = document.createElement('pre');
        outputPre.className = 'tool-result-output';
        outputPre.textContent = block.output || '';
        contentDiv.appendChild(outputPre);

        div.appendChild(contentDiv);
        self.chatMessages.appendChild(div);
    });
};

ClawWebClient.prototype.escapeHtml = function(text) {
    var div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
};

ClawWebClient.prototype.addToolSummaryMessage = function(text, details) {
    var div = document.createElement('div');
    div.className = 'message tool_summary';

    var contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    var header = document.createElement('div');
    header.className = 'tool-summary-header';
    header.innerHTML = '<span class="tool-summary-text">' + this.escapeHtml(text) + '</span>';
    contentDiv.appendChild(header);

    var detailsDiv = document.createElement('div');
    detailsDiv.className = 'tool-summary-details';

    var self = this;
    details.forEach(function(detail) {
        var itemDiv = document.createElement('div');
        itemDiv.className = 'tool-detail-item';

        var itemHeader = document.createElement('div');
        itemHeader.className = 'tool-detail-header';
        itemHeader.innerHTML = '<span class="tool-detail-icon">' + (detail.is_error ? '❌' : '✅') + '</span><span class="tool-detail-name">' + self.escapeHtml(detail.name) + '</span>';
        itemDiv.appendChild(itemHeader);

        if (detail.input && typeof detail.input === 'object' && Object.keys(detail.input).length > 0) {
            var inputPre = document.createElement('pre');
            inputPre.className = 'tool-detail-input';
            inputPre.textContent = JSON.stringify(detail.input, null, 2);
            itemDiv.appendChild(inputPre);
        }

        if (detail.output) {
            var outputPre = document.createElement('pre');
            outputPre.className = 'tool-detail-output';
            outputPre.textContent = detail.output.length > 500 ? detail.output.substring(0, 500) + '...' : detail.output;
            itemDiv.appendChild(outputPre);
        }

        detailsDiv.appendChild(itemDiv);
    });

    contentDiv.appendChild(detailsDiv);

    var footer = document.createElement('div');
    footer.className = 'message-footer';
    var info = document.createElement('div');
    info.className = 'message-footer-info';
    info.innerHTML = '<span class="msg-time">' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</span>';
    footer.appendChild(info);

    div.appendChild(contentDiv);
    div.appendChild(footer);
    this.chatMessages.appendChild(div);
    this.scrollToBottom();
};

ClawWebClient.prototype.addToolCallMessage = function(name, input) {
    var div = document.createElement('div');
    div.className = 'message tool_call';

    var contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    var header = document.createElement('div');
    header.className = 'tool-call-header';
    header.innerHTML = '<span class="tool-call-icon">🔧</span><span class="tool-call-name">' + this.escapeHtml(name) + '</span>';
    contentDiv.appendChild(header);

    if (input && typeof input === 'object') {
        var pre = document.createElement('pre');
        pre.className = 'tool-call-input';
        pre.textContent = JSON.stringify(input, null, 2);
        contentDiv.appendChild(pre);
    }

    var footer = document.createElement('div');
    footer.className = 'message-footer';
    var info = document.createElement('div');
    info.className = 'message-footer-info';
    info.innerHTML = '<span class="msg-time">' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</span><span class="msg-dot">·</span><span class="msg-status">执行中...</span>';
    footer.appendChild(info);

    div.appendChild(contentDiv);
    div.appendChild(footer);
    this.chatMessages.appendChild(div);
    this.scrollToBottom();
};

ClawWebClient.prototype.addToolResultMessage = function(name, output, isError) {
    var div = document.createElement('div');
    div.className = 'message tool_result';

    var contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    var header = document.createElement('div');
    header.className = 'tool-result-header';
    header.innerHTML = '<span class="tool-result-icon">' + (isError ? '❌' : '✅') + '</span><span class="tool-result-name">' + this.escapeHtml(name) + '</span>';
    contentDiv.appendChild(header);

    var outputPre = document.createElement('pre');
    outputPre.className = 'tool-result-output';
    outputPre.textContent = output || '';
    contentDiv.appendChild(outputPre);

    var footer = document.createElement('div');
    footer.className = 'message-footer';
    var info = document.createElement('div');
    info.className = 'message-footer-info';
    info.innerHTML = '<span class="msg-time">' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</span><span class="msg-dot">·</span><span class="msg-status">' + (isError ? '失败' : '成功') + '</span>';
    footer.appendChild(info);

    div.appendChild(contentDiv);
    div.appendChild(footer);
    this.chatMessages.appendChild(div);
    this.scrollToBottom();
};

ClawWebClient.prototype.addToolResultMessage = function(name, output, isError) {
    var div = document.createElement('div');
    div.className = 'message tool_result';

    var contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    var header = document.createElement('div');
    header.className = 'tool-result-header';
    header.innerHTML = '<span class="tool-result-icon">' + (isError ? '❌' : '✅') + '</span><span class="tool-result-name">' + this.escapeHtml(name) + '</span>';
    contentDiv.appendChild(header);

    var outputPre = document.createElement('pre');
    outputPre.className = 'tool-result-output';
    outputPre.textContent = output || '';
    contentDiv.appendChild(outputPre);

    var footer = document.createElement('div');
    footer.className = 'message-footer';
    var info = document.createElement('div');
    info.className = 'message-footer-info';
    info.innerHTML = '<span class="msg-time">' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</span><span class="msg-dot">·</span><span class="msg-status">' + (isError ? '失败' : '成功') + '</span>';
    footer.appendChild(info);

    div.appendChild(contentDiv);
    div.appendChild(footer);
    this.chatMessages.appendChild(div);
    this.scrollToBottom();
};

document.addEventListener('DOMContentLoaded', function() { window.clawClient = new ClawWebClient(); });
