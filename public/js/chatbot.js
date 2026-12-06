// js/chatbot.js
// Floating chat assistant. Only loaded by index.html, so it only appears there.
// It builds its own markup, so index.html just needs the <link> and <script> tags.

(function () {
    const GREETING = "Hey, I'm the Wardrobe.io assistant. Ask me about the site, shipping, sizing, or what to wear with what.";
    const SUGGESTIONS = [
        'How does free shipping work?',
        'How should a hoodie fit?',
        'What goes with cargo pants?'
    ];

    // conversation history sent to the server (the greeting is not included)
    const history = [];
    let busy = false;

    const root = document.createElement('div');
    root.className = 'wchat';
    root.innerHTML = `
        <section class="wchat-panel" id="wchat-panel" role="dialog" aria-label="Wardrobe.io assistant" hidden>
            <header class="wchat-head">
                <div>
                    <p class="wchat-title">Ask Wardrobe</p>
                    <p class="wchat-sub">Site help &amp; style questions</p>
                </div>
                <button type="button" class="wchat-close" aria-label="Close chat">&times;</button>
            </header>
            <div class="wchat-log" id="wchat-log" role="log" aria-live="polite"></div>
            <div class="wchat-chips" id="wchat-chips"></div>
            <div class="wchat-form">
                <input type="text" id="wchat-input" maxlength="500" placeholder="Type your question" aria-label="Your question" autocomplete="off">
                <button type="button" id="wchat-send">Send</button>
            </div>
        </section>
        <button type="button" class="wchat-launcher" id="wchat-launcher" aria-expanded="false" aria-controls="wchat-panel">
            <span class="wchat-launcher-icon" aria-hidden="true">?</span>
            <span>Ask us</span>
        </button>
    `;
    document.body.appendChild(root);

    const panel = root.querySelector('#wchat-panel');
    const launcher = root.querySelector('#wchat-launcher');
    const log = root.querySelector('#wchat-log');
    const chips = root.querySelector('#wchat-chips');
    const input = root.querySelector('#wchat-input');
    const sendBtn = root.querySelector('#wchat-send');

    function addMessage(role, text, extraClass) {
        const bubble = document.createElement('div');
        bubble.className = `wchat-msg wchat-${role}` + (extraClass ? ' ' + extraClass : '');
        bubble.textContent = text; // textContent keeps any HTML in the reply from running
        log.appendChild(bubble);
        log.scrollTop = log.scrollHeight;
        return bubble;
    }

    function setOpen(open) {
        panel.hidden = !open;
        launcher.setAttribute('aria-expanded', String(open));
        root.classList.toggle('is-open', open);
        if (open) {
            if (!log.children.length) {
                addMessage('bot', GREETING);
                SUGGESTIONS.forEach(text => {
                    const chip = document.createElement('button');
                    chip.type = 'button';
                    chip.textContent = text;
                    chip.addEventListener('click', () => send(text));
                    chips.appendChild(chip);
                });
            }
            input.focus();
        }
    }

    async function send(text) {
        text = (text || '').trim();
        if (!text || busy) return;

        busy = true;
        sendBtn.disabled = true;
        chips.innerHTML = ''; // suggestions are only for the first question
        input.value = '';

        addMessage('user', text);
        history.push({ role: 'user', content: text });
        const typing = addMessage('bot', 'Typing...', 'wchat-typing');

        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ messages: history })
            });
            const data = await response.json();
            typing.remove();

            if (!response.ok) throw new Error(data.error || 'Request failed');

            addMessage('bot', data.reply);
            history.push({ role: 'assistant', content: data.reply });
        } catch (error) {
            typing.remove();
            history.pop(); // drop the unanswered question so history stays in order
            addMessage('bot', error.message || 'Could not reach the assistant. Make sure the server is running.', 'wchat-error');
        } finally {
            busy = false;
            sendBtn.disabled = false;
            input.focus();
        }
    }

    launcher.addEventListener('click', () => setOpen(panel.hidden));
    root.querySelector('.wchat-close').addEventListener('click', () => {
        setOpen(false);
        launcher.focus();
    });
    sendBtn.addEventListener('click', () => send(input.value));
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') send(input.value);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !panel.hidden) setOpen(false);
    });
})();
