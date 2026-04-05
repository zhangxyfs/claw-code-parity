const API_FORMATS = [
    { value: 'openai-compatible', label: 'OpenAI Compatible' },
    { value: 'openai-responses', label: 'OpenAI Responses' },
    { value: 'anthropic', label: 'Anthropic' },
    { value: 'bedrock', label: 'Amazon Bedrock' },
    { value: 'google', label: 'Google (Gemini)' }
];

const THEMES = {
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

const DEFAULT_PROVIDERS = [
    { name: 'Anthropic', apiKey: '', baseUrl: 'https://api.anthropic.com', apiFormat: 'anthropic', models: ['claude-sonnet-4-6', 'claude-opus-4-6', 'claude-haiku-4-5-20251213'] },
    { name: 'OpenAI', apiKey: '', baseUrl: 'https://api.openai.com/v1', apiFormat: 'openai-compatible', models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'] },
    { name: 'Google', apiKey: '', baseUrl: 'https://generativelanguage.googleapis.com', apiFormat: 'google', models: ['gemini-2.5-pro', 'gemini-2.0-flash'] }
];

class ClawWebClient {
    constructor() {
        this.ws = null;
        this.isProcessing = false;
        this.reconnectAttempts = 0;
        this.maxReconnectAttempts = 10;
        this.reconnectDelay = 1000;
        this.providers = this.loadProviders();
        this.currentTheme = this.loadTheme();
        this.savedModel = this.loadSavedModel();
        this.totalTokens = this.loadTotalTokens();
        this.currentMessageCount = 0;
        this.projects = this.loadProjects();
        this.currentProjectId = this.loadCurrentProjectId();
        this.messageHistory = {};
        this.isOnboardingComplete = this.loadOnboardingState();

        this.initElements();
        this.applyTheme(this.currentTheme);
        this.initEventListeners();
        this.connect();
        this.updateModelSelect();
        this.updateTokenDisplay();
        this.updateProjectDisplay();

        if (!this.currentProjectId || !this.projects.find(p => p.id === this.currentProjectId)) {
            this.currentProjectId = this.createDefaultProject();
        }

        this.loadProjectMessages();

        if (!this.isOnboardingComplete) {
            this.showOnboarding();
        }
    }

    loadTheme() {
        try { return localStorage.getItem('claw_theme') || 'dark'; } catch (e) { return 'dark'; }
    }
    saveTheme(theme) {
        try { localStorage.setItem('claw_theme', theme); } catch (e) {}
    }

    loadSavedModel() {
        try { return localStorage.getItem('claw_model') || ''; } catch (e) { return ''; }
    }
    saveModel(model) {
        try { localStorage.setItem('claw_model', model); } catch (e) {}
    }

    loadTotalTokens() {
        try { return parseInt(localStorage.getItem('claw_total_tokens') || '0', 10); } catch (e) { return 0; }
    }
    addTokens(count) {
        this.totalTokens += count;
        try { localStorage.setItem('claw_total_tokens', String(this.totalTokens)); } catch (e) {}
        this.updateTokenDisplay();
    }
    resetTokens() {
        this.totalTokens = 0;
        try { localStorage.setItem('claw_total_tokens', '0'); } catch (e) {}
        this.updateTokenDisplay();
    }
    updateTokenDisplay() {
        if (this.tokenCountValue) {
            if (this.totalTokens > 0) {
                this.tokenCountValue.textContent = this.totalTokens.toLocaleString();
                this.tokenCountValue.style.color = '';
            } else {
                this.tokenCountValue.textContent = '0';
            }
        }
    }

    applyTheme(themeId) {
        const theme = THEMES[themeId];
        if (!theme) return;
        document.documentElement.setAttribute('data-theme', themeId);
        Object.entries(theme.colors).forEach(([k, v]) => document.documentElement.style.setProperty(k, v));
        this.currentTheme = themeId;
    }

    loadProviders() {
        try {
            const saved = localStorage.getItem('claw_providers');
            if (saved) {
                return JSON.parse(saved).map(p => ({
                    name: p.name || '', apiKey: p.apiKey || '', baseUrl: p.baseUrl || '',
                    apiFormat: p.apiFormat || 'openai-compatible',
                    models: Array.isArray(p.models) ? p.models : ['']
                }));
            }
        } catch (e) { console.error('Load config failed:', e); }
        return JSON.parse(JSON.stringify(DEFAULT_PROVIDERS));
    }
    saveProviders() {
        try { localStorage.setItem('claw_providers', JSON.stringify(this.providers)); } catch (e) {}
    }

    loadSystemPrompt() {
        try {
            const key = `claw_system_prompt_${this.currentProjectId}`;
            return localStorage.getItem(key) || '';
        } catch (e) { return ''; }
    }
    saveSystemPrompt(prompt) {
        try {
            const key = `claw_system_prompt_${this.currentProjectId}`;
            localStorage.setItem(key, prompt);
        } catch (e) {}
    }

    loadProjects() {
        try {
            const saved = localStorage.getItem('claw_projects');
            if (saved) return JSON.parse(saved);
        } catch (e) { console.error('Load projects failed:', e); }
        return [];
    }
    saveProjects() {
        try { localStorage.setItem('claw_projects', JSON.stringify(this.projects)); } catch (e) {}
    }
    loadCurrentProjectId() {
        try { return localStorage.getItem('claw_current_project') || ''; } catch (e) { return ''; }
    }
    saveCurrentProjectId(id) {
        try { localStorage.setItem('claw_current_project', id); } catch (e) {}
    }
    loadOnboardingState() {
        try {
            if (localStorage.getItem('claw_onboarding_done') === 'true') return true;
            const projects = localStorage.getItem('claw_projects');
            if (projects) {
                try {
                    const parsed = JSON.parse(projects);
                    if (parsed && parsed.length > 0) return true;
                } catch (e) {}
            }
            return false;
        } catch (e) { return false; }
    }
    completeOnboarding() {
        try { localStorage.setItem('claw_onboarding_done', 'true'); } catch (e) {}
        this.isOnboardingComplete = true;
    }
    createDefaultProject() {
        const id = 'default';
        const project = {
            id: id,
            name: '默认项目',
            createdAt: Date.now(),
            updatedAt: Date.now()
        };
        if (!this.projects.find(p => p.id === id)) {
            this.projects.unshift(project);
            this.saveProjects();
        }
        return id;
    }

    initElements() {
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
        this.onboardingModal = document.getElementById('onboarding-modal');
        this.onboardingFolderPathInput = document.getElementById('onboarding-folder-path');
        this.onboardingBrowseBtn = document.getElementById('onboarding-browse-btn');
        this.onboardingFolderName = document.getElementById('onboarding-folder-name');
        this.onboardingNextBtns = document.querySelectorAll('.btn-onboarding-next');
        this.onboardingPrevBtns = document.querySelectorAll('.btn-onboarding-prev');
        this.onboardingFinishBtn = document.querySelector('.btn-onboarding-finish');
    }

    initEventListeners() {
        if (this.sendBtn) {
            this.sendBtn.addEventListener('click', () => {
                if (this.isProcessing) {
                    this.stopMessage();
                } else {
                    this.sendMessage();
                }
            });
        }
        if (this.chatInput) {
            this.chatInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); this.sendMessage(); }
            });
            this.chatInput.addEventListener('input', () => this.autoResizeInput());
        }
        if (this.modelSelect) {
            this.modelSelect.addEventListener('change', () => {
                this.saveModel(this.modelSelect.value);
                this.send({ type: 'set_model', model: this.modelSelect.value });
            });
        }
        if (this.permissionSelect) {
            this.permissionSelect.addEventListener('change', () => {
                this.send({ type: 'set_permission_mode', mode: this.permissionSelect.value });
            });
        }
        if (this.clearSessionBtn) {
            this.clearSessionBtn.addEventListener('click', () => {
                if (confirm('确定要清空当前会话吗？')) {
                    this.resetTokens();
                    this.saveProjectMessages([]);
                    this.currentMessageCount = 0;
                    this.updateMessageCountDisplay();
                    this.send({ type: 'clear_session' });
                }
            });
        }
        if (this.configBtn) {
            this.configBtn.addEventListener('click', () => this.openConfigModal());
        }
        if (this.modalCloseBtn) this.modalCloseBtn.addEventListener('click', () => this.closeConfigModal());
        if (this.modalCancelBtn) this.modalCancelBtn.addEventListener('click', () => this.closeConfigModal());
        if (this.modalSaveBtn) this.modalSaveBtn.addEventListener('click', () => this.saveConfig());
        if (this.addProviderBtn) this.addProviderBtn.addEventListener('click', () => this.addProvider());
        if (this.configModal) this.configModal.addEventListener('click', (e) => { if (e.target === this.configModal) this.closeConfigModal(); });
        
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (this.configModal && this.configModal.classList.contains('active')) this.closeConfigModal();
                if (this.projectModal && this.projectModal.classList.contains('active')) this.closeProjectModal();
                if (this.folderModal && this.folderModal.classList.contains('active')) this.closeFolderModal();
            }
        });
        
        document.querySelectorAll('.suggestion-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.chatInput.value = btn.getAttribute('data-text');
                this.chatInput.focus();
                this.sendMessage();
            });
        });

        if (this.projectBtn) this.projectBtn.addEventListener('click', () => this.openProjectModal());
        if (this.projectModalCloseBtn) this.projectModalCloseBtn.addEventListener('click', () => this.closeProjectModal());
        if (this.projectModal) this.projectModal.addEventListener('click', (e) => { if (e.target === this.projectModal) this.closeProjectModal(); });
        
        if (this.selectFolderBtn) this.selectFolderBtn.addEventListener('click', () => this.openFolderModal());
        if (this.folderModalCloseBtn) this.folderModalCloseBtn.addEventListener('click', () => this.closeFolderModal());
        if (this.folderCancelBtn) this.folderCancelBtn.addEventListener('click', () => this.closeFolderModal());
        if (this.browseFolderBtn) this.browseFolderBtn.addEventListener('click', () => this.browseFolder());
        if (this.folderConfirmBtn) this.folderConfirmBtn.addEventListener('click', () => this.confirmFolder());
        if (this.folderModal) this.folderModal.addEventListener('click', (e) => { if (e.target === this.folderModal) this.closeFolderModal(); });

        this.onboardingNextBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const nextStep = btn.getAttribute('data-next');
                this.showOnboardingStep(nextStep);
            });
        });
        this.onboardingPrevBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const prevStep = btn.getAttribute('data-prev');
                this.showOnboardingStep(prevStep);
            });
        });
        if (this.onboardingBrowseBtn) this.onboardingBrowseBtn.addEventListener('click', () => this.browseOnboardingFolder());
        if (this.onboardingFinishBtn) this.onboardingFinishBtn.addEventListener('click', () => this.finishOnboarding());
    }

    connect() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        this.ws = new WebSocket(wsUrl);
        this.ws.onopen = () => { this.reconnectAttempts = 0; this.reconnectDelay = 1000; this.updateStatus(true); };
        this.ws.onmessage = (e) => this.handleMessage(JSON.parse(e.data));
        this.ws.onclose = () => { this.updateStatus(false); this.scheduleReconnect(); };
        this.ws.onerror = () => this.updateStatus(false);
    }

    scheduleReconnect() {
        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
            this.statusText.textContent = '连接失败，请刷新页面';
            return;
        }
        this.reconnectAttempts++;
        const delay = Math.min(this.reconnectDelay * Math.pow(1.5, this.reconnectAttempts - 1), 30000);
        this.statusText.textContent = `重连中... (${this.reconnectAttempts}/${this.maxReconnectAttempts})`;
        setTimeout(() => this.connect(), delay);
    }

    updateStatus(connected) {
        this.statusDot.className = `status-dot ${connected ? 'connected' : 'disconnected'}`;
        this.statusText.textContent = connected ? '已连接' : '未连接';
    }

    send(data) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(data));
    }

    sendMessage() {
        const content = this.chatInput.value.trim();
        if (!content || this.isProcessing) return;
        
        const selectedModel = this.modelSelect.value;
        const currentProject = this.projects.find(p => p.id === this.currentProjectId);
        const projectPath = currentProject ? currentProject.path : '';

        let provider = null;
        for (const p of this.providers) {
            if (p.models.includes(selectedModel)) {
                provider = { 
                    name: p.name, 
                    api_key: p.apiKey, 
                    base_url: p.baseUrl, 
                    api_format: p.apiFormat, 
                    model: selectedModel,
                    project_path: projectPath
                };
                break;
            }
        }

        const now = new Date();
        const timeStr = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        this.isProcessing = true;
        this.sendBtn.disabled = false;
        this.sendBtn.classList.add('btn-stop');
        document.getElementById('icon-send').style.display = 'none';
        document.getElementById('icon-stop').style.display = 'block';
        
        this.addMessage('user', content, selectedModel, timeStr);
        this.currentMessageCount++;
        this.updateMessageCountDisplay();

        const systemPrompt = this.loadSystemPrompt();
        this.send({ type: 'chat_message', content: content, provider: provider, system_prompt: systemPrompt || null });
        this.chatInput.value = '';
        this.autoResizeInput();
        this.showTypingIndicator();
    }

    stopMessage() {
        if (!this.isProcessing) return;
        this.send({ type: 'stop' });
        this.isProcessing = false;
        this.sendBtn.disabled = false;
        this.sendBtn.classList.remove('btn-stop');
        document.getElementById('icon-send').style.display = 'block';
        document.getElementById('icon-stop').style.display = 'none';
        this.removeTypingIndicator();
        
        // 标记最后一条用户消息为已停止
        this.finalizeLastUserMessage('stopped');
        this.showToast('请求已中止', 'warning');
    }

    finalizeLastUserMessage(status = 'completed') {
        const userMessages = this.chatMessages.querySelectorAll('.message.user');
        if (userMessages.length > 0) {
            const lastUserMsg = userMessages[userMessages.length - 1];
            const meta = lastUserMsg.querySelector('.message-meta');
            if (meta) {
                meta.classList.add('visible');
                const statusBadge = meta.querySelector('.msg-status');
                if (statusBadge) {
                    statusBadge.textContent = status === 'stopped' ? '已中止' : '已完成';
                    statusBadge.className = `msg-status ${status === 'stopped' ? 'status-stopped' : 'status-completed'}`;
                }
            }
        }
    }

    handleMessage(data) {
        switch (data.type) {
            case 'session_created':
                this.sessionIdValue.textContent = data.session_id;
                this.showToast('新会话已创建', 'success');
                break;
            case 'message':
                this.removeTypingIndicator();
                this.addMessage(data.role, data.content);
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
                
                if (data.usage) {
                    const inputTokens = data.usage.input_tokens || 0;
                    const outputTokens = data.usage.output_tokens || 0;
                    const total = inputTokens + outputTokens;
                    this.addTokens(total);
                    this.showToast(`完成 - 消耗 ${total.toLocaleString()} tokens`, 'info');
                }
                this.saveCurrentProjectMessages();
                break;
            case 'stream_error':
                this.isProcessing = false;
                this.sendBtn.disabled = false;
                this.sendBtn.classList.remove('btn-stop');
                document.getElementById('icon-send').style.display = 'block';
                document.getElementById('icon-stop').style.display = 'none';
                this.removeTypingIndicator();
                this.finalizeLastUserMessage('error');
                this.addMessage('assistant', `错误: ${data.error}`);
                this.showToast(data.error, 'error');
                break;
            case 'status':
                this.sessionIdValue.textContent = data.session_id;
                this.currentMessageCount = data.message_count;
                this.updateMessageCountDisplay();
                break;
            case 'error':
                this.addMessage('assistant', `系统错误: ${data.error}`);
                this.showToast(data.error, 'error');
                break;
            case 'info':
                this.showToast(data.message, 'info');
                break;
        }
    }

    updateMessageCountDisplay() {
        if (this.messageCountValue) {
            this.messageCountValue.textContent = this.currentMessageCount;
        }
    }

    showToast(msg, type = 'info') {
        const c = document.getElementById('toast-container');
        if (!c) return;
        const t = document.createElement('div');
        t.className = `toast toast-${type}`;
        t.textContent = msg;
        c.appendChild(t);
        setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, 3000);
    }

    addMessage(role, content, model = '', time = '') {
        const div = document.createElement('div');
        div.className = `message ${role}`;
        
        const av = document.createElement('div');
        av.className = 'message-avatar';
        av.textContent = role === 'user' ? '👤' : role === 'tool_use' ? '🔧' : '🦞';
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.innerHTML = this.formatMessage(content);
        
        div.appendChild(av);
        div.appendChild(contentDiv);
        
        // 用户消息添加元数据
        if (role === 'user' && model && time) {
            const meta = document.createElement('div');
            meta.className = 'message-meta';
            meta.innerHTML = `
                <span class="msg-model">${model}</span>
                <span class="msg-time">${time}</span>
                <span class="msg-status status-pending">处理中...</span>
                <button class="btn-reset-node" title="重置到此节点">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                        <path d="M3 3v5h5"/>
                    </svg>
                    重置到此
                </button>
            `;
            const resetBtn = meta.querySelector('.btn-reset-node');
            resetBtn.addEventListener('click', () => this.resetToNode(div));
            div.appendChild(meta);
        }
        
        this.chatMessages.appendChild(div);
        this.scrollToBottom();
    }

    resetToNode(messageEl) {
        if (!confirm('确定要重置到此节点吗？此节点之后的所有消息将被删除。')) return;
        
        let nextEl = messageEl.nextElementSibling;
        while (nextEl) {
            const toRemove = nextEl;
            nextEl = nextEl.nextElementSibling;
            toRemove.remove();
        }
        
        this.saveCurrentProjectMessages();
        this.currentMessageCount = this.chatMessages.querySelectorAll('.message').length;
        this.updateMessageCountDisplay();
        this.showToast('已重置到此节点', 'success');
    }

    appendToAssistantMessage(content) {
        let last = this.chatMessages.querySelector('.message.assistant:last-of-type');
        if (!last) { this.addMessage('assistant', ''); last = this.chatMessages.querySelector('.message.assistant:last-of-type'); }
        const ct = last.querySelector('.message-content');
        ct.innerHTML = this.formatMessage(ct.textContent + content);
        this.scrollToBottom();
    }

    showTypingIndicator() {
        const div = document.createElement('div');
        div.className = 'message assistant typing'; div.id = 'typing-indicator';
        const av = document.createElement('div'); av.className = 'message-avatar'; av.textContent = '🦞';
        const ind = document.createElement('div'); ind.className = 'typing-indicator'; ind.innerHTML = '<span></span><span></span><span></span>';
        div.appendChild(av); div.appendChild(ind);
        this.chatMessages.appendChild(div); this.scrollToBottom();
    }

    removeTypingIndicator() { const el = document.getElementById('typing-indicator'); if (el) el.remove(); }

    formatMessage(text) {
        let f = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        f = f.replace(/```(\w*)\n([\s\S]*?)```/g, (_, l, c) => `<pre><code class="language-${l}">${c.trim()}</code></pre>`);
        f = f.replace(/`([^`]+)`/g, '<code>$1</code>');
        f = f.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        f = f.replace(/\*(.+?)\*/g, '<em>$1</em>');
        return f.replace(/\n/g, '<br>');
    }

    autoResizeInput() { this.chatInput.style.height = 'auto'; this.chatInput.style.height = Math.min(this.chatInput.scrollHeight, 150) + 'px'; }
    scrollToBottom() { this.chatMessages.scrollTop = this.chatMessages.scrollHeight; }

    openConfigModal() {
        this.renderThemeGrid();
        this.renderProviderList();
        this.renderSystemPrompt();
        this.configModal.classList.add('active');
    }
    closeConfigModal() { this.configModal.classList.remove('active'); }

    renderThemeGrid() {
        this.themeGrid.innerHTML = '';
        Object.keys(THEMES).forEach(id => {
            const th = THEMES[id];
            const card = document.createElement('div');
            card.className = `theme-card${id === this.currentTheme ? ' active' : ''}`;
            const prev = document.createElement('div'); prev.className = 'theme-preview';
            prev.style.background = th.colors['--bg-primary']; prev.style.borderColor = th.colors['--border-color'];
            const d1 = document.createElement('div'); d1.className = 'theme-accent-dot'; d1.style.background = th.colors['--accent-primary'];
            const d2 = document.createElement('div'); d2.className = 'theme-accent-dot'; d2.style.background = th.colors['--accent-danger'];
            prev.appendChild(d1); prev.appendChild(d2);
            const nm = document.createElement('div'); nm.className = 'theme-name'; nm.textContent = `${th.icon} ${th.name}`;
            card.appendChild(prev); card.appendChild(nm);
            card.addEventListener('click', () => { this.applyTheme(id); this.renderThemeGrid(); });
            this.themeGrid.appendChild(card);
        });
    }

    renderSystemPrompt() {
        const textarea = document.getElementById('system-prompt-input');
        if (textarea) textarea.value = this.loadSystemPrompt();
    }

    renderProviderList() {
        this.providerList.innerHTML = '';
        this.providers.forEach((p, i) => this.providerList.appendChild(this.createProviderCard(p, i)));
    }

    createProviderCard(p, idx) {
        const card = document.createElement('div'); card.className = 'provider-card';
        const hdr = document.createElement('div'); hdr.className = 'provider-card-header';
        const ni = document.createElement('input'); ni.type = 'text'; ni.className = 'provider-name-input'; ni.value = p.name; ni.placeholder = '厂商名称';
        ni.addEventListener('change', () => { this.providers[idx].name = ni.value; });
        const db = document.createElement('button'); db.className = 'provider-delete-btn'; db.textContent = '×'; db.title = '删除厂商';
        db.addEventListener('click', () => { this.providers.splice(idx, 1); this.renderProviderList(); });
        hdr.appendChild(ni); hdr.appendChild(db);

        const akf = document.createElement('div'); akf.className = 'provider-field-row';
        const akl = document.createElement('span'); akl.className = 'field-label'; akl.textContent = 'API 密钥:';
        const aki = document.createElement('input'); aki.type = 'password'; aki.className = 'field-input'; aki.value = p.apiKey || ''; aki.placeholder = 'sk-...'; aki.autocomplete = 'off';
        aki.addEventListener('change', () => { this.providers[idx].apiKey = aki.value; });
        const tb = document.createElement('button'); tb.className = 'btn btn-small btn-toggle-key'; tb.textContent = '显示';
        tb.addEventListener('click', () => { const isP = aki.type === 'password'; aki.type = isP ? 'text' : 'password'; tb.textContent = isP ? '隐藏' : '显示'; });
        akf.appendChild(akl); akf.appendChild(aki); akf.appendChild(tb);

        const baf = document.createElement('div'); baf.className = 'provider-field-row';
        const bal = document.createElement('span'); bal.className = 'field-label'; bal.textContent = 'Base URL:';
        const bai = document.createElement('input'); bai.type = 'text'; bai.className = 'field-input'; bai.value = p.baseUrl || ''; bai.placeholder = 'https://api.example.com';
        bai.addEventListener('change', () => { this.providers[idx].baseUrl = bai.value; });
        baf.appendChild(bal); baf.appendChild(bai);

        const aff = document.createElement('div'); aff.className = 'provider-field-row';
        const afl = document.createElement('span'); afl.className = 'field-label'; afl.textContent = '接口格式:';
        const afs = document.createElement('select'); afs.className = 'field-input field-select';
        API_FORMATS.forEach(fmt => {
            const opt = document.createElement('option'); opt.value = fmt.value; opt.textContent = fmt.label;
            if (fmt.value === (p.apiFormat || 'openai-compatible')) opt.selected = true;
            afs.appendChild(opt);
        });
        afs.addEventListener('change', () => { this.providers[idx].apiFormat = afs.value; });
        aff.appendChild(afl); aff.appendChild(afs);

        const ml = document.createElement('div'); ml.className = 'model-list';
        p.models.forEach((m, mi) => ml.appendChild(this.createModelItem(m, idx, mi)));
        const amb = document.createElement('button'); amb.className = 'add-model-btn'; amb.textContent = '+ 添加模型';
        amb.addEventListener('click', () => {
            this.providers[idx].models.push(''); this.renderProviderList();
            const cards = this.providerList.querySelectorAll('.provider-card');
            const tgt = cards[idx];
            if (tgt) { const its = tgt.querySelectorAll('.model-item'); if (its.length > 0) { const li = its[its.length - 1].querySelector('input'); if (li) li.focus(); } }
        });

        card.appendChild(hdr); card.appendChild(akf); card.appendChild(baf); card.appendChild(aff); card.appendChild(ml); card.appendChild(amb);
        return card;
    }

    createModelItem(m, pIdx, mIdx) {
        const item = document.createElement('div'); item.className = 'model-item';
        const lb = document.createElement('span'); lb.className = 'model-label'; lb.textContent = `模型${mIdx + 1}:`;
        const inp = document.createElement('input'); inp.type = 'text'; inp.value = m; inp.placeholder = '模型名称';
        inp.addEventListener('change', () => { this.providers[pIdx].models[mIdx] = inp.value; });
        const db = document.createElement('button'); db.className = 'model-delete'; db.textContent = '×'; db.title = '删除模型';
        db.addEventListener('click', () => { this.providers[pIdx].models.splice(mIdx, 1); this.renderProviderList(); });
        item.appendChild(lb); item.appendChild(inp); item.appendChild(db);
        return item;
    }

    addProvider() {
        this.providers.push({ name: '', apiKey: '', baseUrl: '', apiFormat: 'openai-compatible', models: [''] });
        this.renderProviderList();
        const cards = this.providerList.querySelectorAll('.provider-card');
        if (cards.length > 0) { const ni = cards[cards.length - 1].querySelector('.provider-name-input'); if (ni) ni.focus(); }
    }

    saveConfig() {
        this.providers = this.providers.filter(p => p.name.trim() !== '');
        this.providers.forEach(p => { p.models = p.models.filter(m => m.trim() !== ''); });
        this.saveProviders();
        this.saveTheme(this.currentTheme);
        const sysPrompt = document.getElementById('system-prompt-input');
        if (sysPrompt) this.saveSystemPrompt(sysPrompt.value);
        this.updateModelSelect();
        this.closeConfigModal();
        this.showToast('配置已保存', 'success');
    }

    updateModelSelect() {
        if (!this.modelSelect) return;
        this.modelSelect.innerHTML = '';
        this.providers.forEach(p => {
            p.models.forEach(m => {
                if (m.trim()) {
                    const opt = document.createElement('option');
                    opt.value = m.trim(); opt.textContent = `${p.name} - ${m.trim()}`;
                    this.modelSelect.appendChild(opt);
                }
            });
        });
        if (this.savedModel && this.modelSelect.querySelector(`option[value="${this.savedModel}"]`)) {
            this.modelSelect.value = this.savedModel;
        }
    }

    updateProjectDisplay() {
        const project = this.projects.find(p => p.id === this.currentProjectId);
        if (this.projectNameEl) {
            this.projectNameEl.textContent = project ? project.name : '默认项目';
        }
    }

    openProjectModal() {
        this.renderProjectList();
        this.projectModal.classList.add('active');
    }

    closeProjectModal() {
        this.projectModal.classList.remove('active');
    }

    renderProjectList() {
        this.projectListEl.innerHTML = '';
        const sorted = [...this.projects].sort((a, b) => b.updatedAt - a.updatedAt);
        sorted.forEach(project => {
            const item = document.createElement('div');
            item.className = `project-item${project.id === this.currentProjectId ? ' active' : ''}`;

            const icon = document.createElement('span');
            icon.className = 'project-item-icon';
            icon.textContent = '📁';

            const info = document.createElement('div');
            info.className = 'project-item-info';

            const name = document.createElement('div');
            name.className = 'project-item-name';
            name.textContent = project.name;

            const time = document.createElement('div');
            time.className = 'project-item-time';
            time.textContent = this.formatTime(project.updatedAt);

            info.appendChild(name);
            info.appendChild(time);

            if (project.path) {
                const path = document.createElement('div');
                path.className = 'project-item-path';
                path.textContent = project.path;
                path.title = project.path;
                info.appendChild(path);
            }

            item.appendChild(icon);
            item.appendChild(info);

            if (project.id !== this.currentProjectId) {
                item.addEventListener('click', () => this.switchProject(project.id));
            }

            const actions = document.createElement('div');
            actions.className = 'project-item-actions';
            if (project.id !== 'default') {
                const delBtn = document.createElement('button');
                delBtn.textContent = '×';
                delBtn.title = '删除项目';
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.deleteProject(project.id);
                });
                actions.appendChild(delBtn);
            }
            item.appendChild(actions);

            this.projectListEl.appendChild(item);
        });
    }

    formatTime(timestamp) {
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now - date;
        if (diff < 60000) return '刚刚';
        if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
        if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
        if (diff < 604800000) return Math.floor(diff / 86400000) + ' 天前';
        return date.toLocaleDateString('zh-CN');
    }

    switchProject(projectId) {
        this.saveCurrentProjectMessages();
        this.currentProjectId = projectId;
        this.saveCurrentProjectId(projectId);
        this.updateProjectDisplay();
        this.loadProjectMessages();
        this.closeProjectModal();
        this.showToast('已切换到项目', 'success');
    }

    openFolderModal() {
        this.folderPathInput.value = '';
        this.folderNameDisplay.textContent = '';
        this.folderNameDisplay.classList.remove('visible');
        this.folderModal.classList.add('active');
    }

    closeFolderModal() {
        this.folderModal.classList.remove('active');
    }

    async browseFolder() {
        if ('showDirectoryPicker' in window) {
            try {
                const handle = await window.showDirectoryPicker();
                const path = handle.name;
                this.folderPathInput.value = path;
                this.folderNameDisplay.textContent = `📁 ${handle.name}`;
                this.folderNameDisplay.classList.add('visible');
            } catch (e) {
                if (e.name !== 'AbortError') {
                    this.showToast('选择文件夹失败: ' + e.message, 'error');
                }
            }
        } else {
            this.showToast('当前浏览器不支持文件夹选择，请手动输入路径', 'warning');
            this.folderPathInput.removeAttribute('readonly');
            this.folderPathInput.placeholder = '请输入文件夹路径...';
            this.folderPathInput.focus();
        }
    }

    async confirmFolder() {
        const path = this.folderPathInput.value.trim();
        if (!path) {
            this.showToast('请选择或输入文件夹路径', 'warning');
            return;
        }

        const folderName = path.split(/[\\/]/).filter(Boolean).pop() || path;
        const id = 'folder_' + Date.now();
        const project = {
            id: id,
            name: folderName,
            path: path,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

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
    }

    deleteProject(projectId) {
        if (projectId === 'default') {
            this.showToast('默认项目不能删除', 'warning');
            return;
        }
        if (!confirm('确定要删除此项目吗？所有消息记录将被清除。')) return;
        this.projects = this.projects.filter(p => p.id !== projectId);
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
    }

    saveCurrentProjectMessages() {
        const messages = [];
        this.chatMessages.querySelectorAll('.message').forEach(el => {
            const role = el.classList.contains('user') ? 'user' : el.classList.contains('tool_use') ? 'tool_use' : 'assistant';
            const content = el.querySelector('.message-content');
            if (content) {
                messages.push({ role: role, content: content.innerHTML });
            }
        });
        this.messageHistory[this.currentProjectId] = messages;
        try { localStorage.setItem('claw_messages_' + this.currentProjectId, JSON.stringify(messages)); } catch (e) {}
        const project = this.projects.find(p => p.id === this.currentProjectId);
        if (project) {
            project.updatedAt = Date.now();
            this.saveProjects();
        }
    }

    loadProjectMessages() {
        const saved = this.messageHistory[this.currentProjectId];
        if (saved && saved.length > 0) {
            this.renderSavedMessages(saved);
        } else {
            try {
                const raw = localStorage.getItem('claw_messages_' + this.currentProjectId);
                if (raw) {
                    const messages = JSON.parse(raw);
                    this.messageHistory[this.currentProjectId] = messages;
                    this.renderSavedMessages(messages);
                } else {
                    this.renderChatMessages();
                }
            } catch (e) {
                this.renderChatMessages();
            }
        }
        this.currentMessageCount = this.chatMessages.querySelectorAll('.message').length;
        this.updateMessageCountDisplay();
    }

    renderSavedMessages(messages) {
        this.chatMessages.innerHTML = '';
        messages.forEach(msg => {
            const div = document.createElement('div');
            div.className = `message ${msg.role}`;
            const av = document.createElement('div');
            av.className = 'message-avatar';
            av.textContent = msg.role === 'user' ? '👤' : msg.role === 'tool_use' ? '🔧' : '🦞';
            const ct = document.createElement('div');
            ct.className = 'message-content';
            ct.innerHTML = msg.content;
            div.appendChild(av); div.appendChild(ct);
            this.chatMessages.appendChild(div);
        });
        this.scrollToBottom();
    }

    renderChatMessages() {
        this.chatMessages.innerHTML = '';
        const welcome = document.createElement('div');
        welcome.className = 'welcome-message';
        welcome.innerHTML = `
            <h2>欢迎使用 Claw Web</h2>
            <p>AI 编程助手已就绪，请输入您的问题或任务。</p>
            <div class="suggestions">
                <button class="suggestion-btn" data-text="解释一下这个项目的结构">📁 解释项目结构</button>
                <button class="suggestion-btn" data-text="帮我写一个 Rust 函数">🦀 编写 Rust 代码</button>
                <button class="suggestion-btn" data-text="审查当前代码的安全问题">🔒 安全审查</button>
            </div>
        `;
        this.chatMessages.appendChild(welcome);
        document.querySelectorAll('.suggestion-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.chatInput.value = btn.getAttribute('data-text');
                this.chatInput.focus();
                this.sendMessage();
            });
        });
    }

    showOnboarding() {
        this.onboardingModal.classList.add('active');
        this.showOnboardingStep(1);
    }

    showOnboardingStep(step) {
        document.querySelectorAll('.onboarding-step').forEach(s => {
            s.style.display = s.getAttribute('data-step') === String(step) ? 'block' : 'none';
        });
    }

    async browseOnboardingFolder() {
        if ('showDirectoryPicker' in window) {
            try {
                const handle = await window.showDirectoryPicker();
                this.onboardingFolderPathInput.value = handle.name;
                this.onboardingFolderName.textContent = `📁 ${handle.name}`;
                this.onboardingFolderName.classList.add('visible');
            } catch (e) {
                if (e.name !== 'AbortError') {
                    this.showToast('选择文件夹失败: ' + e.message, 'error');
                }
            }
        } else {
            this.showToast('当前浏览器不支持文件夹选择，请手动输入路径', 'warning');
            this.onboardingFolderPathInput.removeAttribute('readonly');
            this.onboardingFolderPathInput.placeholder = '请输入文件夹路径...';
            this.onboardingFolderPathInput.focus();
        }
    }

    finishOnboarding() {
        const path = this.onboardingFolderPathInput.value.trim();
        if (!path) {
            this.showToast('请选择或输入项目文件夹路径', 'warning');
            return;
        }

        const folderName = path.split(/[\\/]/).filter(Boolean).pop() || path;
        const id = 'folder_' + Date.now();
        const project = {
            id: id,
            name: folderName,
            path: path,
            createdAt: Date.now(),
            updatedAt: Date.now()
        };

        this.projects.unshift(project);
        this.saveProjects();
        this.currentProjectId = id;
        this.saveCurrentProjectId(id);
        this.messageHistory[id] = [];

        this.completeOnboarding();
        this.onboardingModal.classList.remove('active');

        this.connect();
        this.updateModelSelect();
        this.updateTokenDisplay();
        this.updateProjectDisplay();
        this.renderChatMessages();
        this.showToast('欢迎使用 Claw Web!', 'success');
    }
}

document.addEventListener('DOMContentLoaded', () => { window.clawClient = new ClawWebClient(); });
