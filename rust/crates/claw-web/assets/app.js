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

        this.initElements();
        if (!this.chatInput || !this.modelSelect || !this.configBtn) {
            console.error('ClawWeb: Missing critical DOM elements');
            return;
        }

        this.applyTheme(this.currentTheme);
        this.initEventListeners();
        this.connect();
        this.updateModelSelect();
        this.updateTokenDisplay();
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
        try { return localStorage.getItem('claw_system_prompt') || ''; } catch (e) { return ''; }
    }
    saveSystemPrompt(prompt) {
        try { localStorage.setItem('claw_system_prompt', prompt); } catch (e) {}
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
        this.configModal = document.getElementById('config-modal');
        this.modalCloseBtn = document.getElementById('modal-close-btn');
        this.modalCancelBtn = document.getElementById('modal-cancel-btn');
        this.modalSaveBtn = document.getElementById('modal-save-btn');
        this.providerList = document.getElementById('provider-list');
        this.addProviderBtn = document.getElementById('add-provider-btn');
        this.themeGrid = document.getElementById('theme-grid');
    }

    initEventListeners() {
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        this.chatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); this.sendMessage(); }
        });
        this.chatInput.addEventListener('input', () => this.autoResizeInput());
        this.modelSelect.addEventListener('change', () => {
            this.saveModel(this.modelSelect.value);
            this.send({ type: 'set_model', model: this.modelSelect.value });
        });
        this.permissionSelect.addEventListener('change', () => {
            this.send({ type: 'set_permission_mode', mode: this.permissionSelect.value });
        });
        this.clearSessionBtn.addEventListener('click', () => {
            if (confirm('确定要清空当前会话吗？')) {
                this.resetTokens();
                this.send({ type: 'clear_session' });
            }
        });
        this.configBtn.addEventListener('click', () => this.openConfigModal());
        this.modalCloseBtn.addEventListener('click', () => this.closeConfigModal());
        this.modalCancelBtn.addEventListener('click', () => this.closeConfigModal());
        this.modalSaveBtn.addEventListener('click', () => this.saveConfig());
        this.addProviderBtn.addEventListener('click', () => this.addProvider());
        this.configModal.addEventListener('click', (e) => { if (e.target === this.configModal) this.closeConfigModal(); });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.configModal.classList.contains('active')) this.closeConfigModal();
        });
        document.querySelectorAll('.suggestion-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.chatInput.value = btn.getAttribute('data-text');
                this.chatInput.focus();
                this.sendMessage();
            });
        });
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
        this.isProcessing = true;
        this.sendBtn.disabled = true;
        this.addMessage('user', content);
        this.currentMessageCount++;
        this.updateMessageCountDisplay();

        const selectedModel = this.modelSelect.value;
        let provider = null;
        for (const p of this.providers) {
            if (p.models.includes(selectedModel)) {
                provider = { name: p.name, api_key: p.apiKey, base_url: p.baseUrl, api_format: p.apiFormat, model: selectedModel };
                break;
            }
        }

        const systemPrompt = this.loadSystemPrompt();

        this.send({ type: 'chat_message', content: content, provider: provider, system_prompt: systemPrompt || null });
        this.chatInput.value = '';
        this.autoResizeInput();
        this.showTypingIndicator();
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
                if (data.usage) {
                    const inputTokens = data.usage.input_tokens || 0;
                    const outputTokens = data.usage.output_tokens || 0;
                    const total = inputTokens + outputTokens;
                    this.addTokens(total);
                    this.showToast(`完成 - 消耗 ${total.toLocaleString()} tokens`, 'info');
                }
                break;
            case 'stream_error':
                this.isProcessing = false;
                this.sendBtn.disabled = false;
                this.removeTypingIndicator();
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

    addMessage(role, content) {
        const div = document.createElement('div');
        div.className = `message ${role}`;
        const av = document.createElement('div');
        av.className = 'message-avatar';
        av.textContent = role === 'user' ? '👤' : role === 'tool_use' ? '🔧' : '🦞';
        const ct = document.createElement('div');
        ct.className = 'message-content';
        ct.innerHTML = this.formatMessage(content);
        div.appendChild(av); div.appendChild(ct);
        this.chatMessages.appendChild(div);
        this.scrollToBottom();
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
        const section = document.getElementById('system-prompt-section');
        if (!section) return;
        const textarea = document.getElementById('system-prompt-input');
        if (textarea) {
            textarea.value = this.loadSystemPrompt();
        }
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
}

document.addEventListener('DOMContentLoaded', () => { window.clawClient = new ClawWebClient(); });
