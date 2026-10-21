(() => {
    'use strict';
    const root = document.querySelector('[data-admin-chat]');
    if (!root) return;
    const find = name => root.querySelector(`[data-chat-${name}]`);
    const list = find('list'), messages = find('messages'), input = find('input');
    const status = find('status'), retry = find('retry'), dialog = find('dialog');
    let conversations = [], active = null, ready = false, busy = false, failed = null, dialogAction = null;
    const uuid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    const element = (tag, text, className) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (className) node.className = className;
        return node;
    };
    async function request(url, method = 'GET', body) {
        let response;
        try {
            response = await fetch(url, {
                method, credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content },
                ...(body ? { body: JSON.stringify(body) } : {}),
            });
        } catch (_) {
            throw new Error('Cannot connect. Check your connection and that Laravel is running, then retry.');
        }
        if (response.redirected || [401, 419].includes(response.status)) {
            throw new Error('Your login has expired. Sign in again, then reopen this conversation.');
        }
        if (response.status === 403) throw new Error('Administrator access is required.');
        if (response.status === 429) throw new Error('Too many requests. Wait a minute, then retry.');
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || typeof data !== 'object') {
            throw new Error(response.status === 503
                ? 'The AI service is unavailable. Check the FastAPI terminal, then retry.'
                : 'The request could not be completed. Please try again.');
        }
        return data;
    }
    function controls() {
        find('send').disabled = !ready || busy || !!failed || !input.value.trim();
        input.disabled = !ready || busy || !!failed;
        find('new').disabled = !ready || busy;
        find('reload').disabled = busy;
        const saved = active && conversations.some(c => c.id === active.id);
        find('rename').disabled = !saved || busy;
        find('delete').disabled = !saved || busy;
        retry.hidden = !failed;
        retry.disabled = busy;
        list.querySelectorAll('button').forEach(button => { button.disabled = busy; });
        find('form').setAttribute('aria-busy', String(busy));
    }
    function renderList() {
        list.replaceChildren();
        if (!conversations.length) list.append(element('p', 'No conversations yet. Ask your first question.', 'muted'));
        conversations.forEach(conversation => {
            const button = element('button', undefined, 'chat-conversation');
            button.type = 'button';
            button.setAttribute('aria-pressed', String(active?.id === conversation.id));
            button.append(element('strong', conversation.title || 'Conversation'));
            button.append(element('span', conversation.preview || 'Start a conversation'));
            button.addEventListener('click', () => {
                if (busy) return;
                active = conversation; failed = null; input.value = ''; status.textContent = '';
                render();
            });
            list.append(button);
        });
    }
    function renderMessages() {
        messages.replaceChildren();
        find('title').textContent = active?.title || 'New conversation';
        if (!active?.messages.length) {
            const empty = element('div', undefined, 'chat-welcome');
            empty.append(element('span', 'AI', 'chat-ai-mark'));
            empty.append(element('h3', 'What would you like to know?'));
            empty.append(element('p', 'Ask about published news, research, or historical information.', 'muted'));
            const suggestions = element('div', undefined, 'chat-suggestions');
            ['What do the indexed sources say about long COVID?', 'What happened during the vaccine rollout in 2021?'].forEach(question => {
                const button = element('button', question, 'button secondary');
                button.type = 'button';
                button.addEventListener('click', () => { if (!ready || busy) return; input.value = question; controls(); input.focus(); });
                suggestions.append(button);
            });
            empty.append(suggestions); messages.append(empty);
        }
        (active?.messages || []).forEach(message => {
            const bubble = element('article', undefined, `chat-message ${message.role === 'user' ? 'chat-user' : 'chat-assistant'}`);
            bubble.append(element('strong', message.role === 'user' ? 'You' : 'COVID AI', 'chat-speaker'));
            bubble.append(element('p', message.text, 'chat-message-text'));
            const sources = element('div', undefined, 'chat-sources');
            (Array.isArray(message.sources) ? message.sources : []).forEach((source, index) => {
                let url;
                try { url = new URL(source.url); } catch (_) { return; }
                if (!['https:', 'http:'].includes(url.protocol)) return;
                const link = element('a', `${index + 1}. ${source.title || url.hostname}`, 'text-link');
                link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
                sources.append(link);
            });
            if (sources.childNodes.length) bubble.append(sources);
            messages.append(bubble);
        });
        messages.scrollTop = messages.scrollHeight;
    }
    function render() { renderList(); renderMessages(); controls(); }
    function newChat() {
        active = { id: 'admin-' + uuid(), title: 'New conversation', messages: [] };
        failed = null; input.value = ''; status.textContent = ''; render(); input.focus();
    }
    async function loadHistory() {
        busy = true; controls(); status.textContent = 'Loading saved conversations…';
        try {
            const data = await request(root.dataset.historyUrl);
            if (!Array.isArray(data.conversations)) throw new Error('Could not read conversation history. Please refresh history.');
            conversations = data.conversations;
            active = conversations.find(c => c.id === active?.id) || conversations[0] || null;
            ready = true; failed = null;
            if (!active) newChat();
            status.textContent = '';
        } catch (error) { status.textContent = error.message; }
        finally { busy = false; render(); }
    }
    async function send(previous = null) {
        const text = (previous?.message || input.value).trim();
        if (!ready || busy || (failed && !previous) || !text || text.length > 2000) return;
        if (!active) newChat();
        const target = active;
        const payload = previous || { message: text, session_id: target.id, request_id: uuid(),
            title: target.messages.length ? target.title : Array.from(text).slice(0, 60).join('') };
        busy = true; failed = null;
        if (!previous) target.messages.push({ role: 'user', text, sources: [] });
        input.value = ''; status.textContent = 'Searching your indexed sources and preparing an answer…'; render();
        try {
            const data = await request(root.dataset.sendUrl, 'POST', payload);
            if (typeof data.answer !== 'string' || !data.answer.trim()) throw new Error('The AI returned an empty answer. Please retry.');
            target.title = payload.title; target.preview = data.answer;
            target.messages.push({ role: 'assistant', text: data.answer, sources: data.sources || [] });
            conversations = [target, ...conversations.filter(c => c.id !== target.id)];
            status.textContent = 'Answer saved to your account.';
        } catch (error) { failed = payload; status.textContent = error.message; }
        finally { busy = false; render(); input.focus(); }
    }
    function openDialog(action) {
        if (busy || !active) return;
        dialogAction = action;
        const deleting = action === 'delete';
        root.querySelector('#chat-dialog-title').textContent = deleting ? 'Delete conversation?' : 'Rename conversation';
        find('dialog-description').textContent = deleting ? 'This removes this conversation from your account, including Expo when using the same account.' : 'Choose a name that is easy to find later.';
        find('name').hidden = find('name-label').hidden = deleting;
        find('name').required = !deleting; find('name').value = active.title;
        find('dialog-confirm').textContent = deleting ? 'Delete conversation' : 'Save name';
        find('dialog-error').textContent = ''; dialog.showModal();
        (deleting ? find('dialog-cancel') : find('name')).focus();
    }
    find('dialog-form').addEventListener('submit', async event => {
        event.preventDefault();
        if (busy || !active) return;
        const title = find('name').value.trim();
        if (dialogAction !== 'delete' && !title) { find('dialog-error').textContent = 'Enter a conversation name.'; return; }
        busy = true; controls(); find('dialog-confirm').disabled = find('dialog-cancel').disabled = true;
        try {
            await request(`${root.dataset.historyUrl}/${encodeURIComponent(active.id)}`, dialogAction === 'delete' ? 'DELETE' : 'PATCH', dialogAction === 'delete' ? undefined : { title });
            if (dialogAction === 'delete') {
                conversations = conversations.filter(c => c.id !== active.id);
                active = conversations[0] || null; failed = null;
                if (!active) newChat();
                status.textContent = 'Conversation deleted.';
            } else { active.title = title; status.textContent = 'Conversation renamed.'; }
            dialog.close(); render();
        } catch (error) { find('dialog-error').textContent = error.message; }
        finally { busy = false; find('dialog-confirm').disabled = find('dialog-cancel').disabled = false; controls(); }
    });
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    find('dialog-cancel').addEventListener('click', () => dialog.close());
    find('rename').addEventListener('click', () => openDialog('rename'));
    find('delete').addEventListener('click', () => openDialog('delete'));
    find('new').addEventListener('click', () => { if (!busy) newChat(); });
    find('reload').addEventListener('click', () => { if (!busy) loadHistory(); });
    find('form').addEventListener('submit', event => { event.preventDefault(); send(); });
    input.addEventListener('input', controls);
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); send(); }
    });
    retry.addEventListener('click', () => { if (failed) send(failed); });
    loadHistory();
})();
