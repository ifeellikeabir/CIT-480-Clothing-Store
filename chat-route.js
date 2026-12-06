// chat-route.js (Gemini version)
// Adds POST /api/chat to your Express server.
// The API key stays on the server, never in the browser.
//
// Setup:
//   1. Set an environment variable:  GEMINI_API_KEY=your-key-from-aistudio
//      (optional)                    GEMINI_MODEL=model-name-from-google-docs
//   2. In server.js, make sure JSON parsing is on:  app.use(express.json());
//   3. In server.js, add:  require('./chat-route')(app);
//
// Needs Node 18+ (built-in fetch).

const API_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
// Model names change over time. If requests fail with a "model not found" error,
// set GEMINI_MODEL to a current Flash model listed in Google AI Studio.
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

const SYSTEM_PROMPT = `You are the Wardrobe.io style assistant, a friendly helper on the Wardrobe.io online clothing store.

About the store:
- Wardrobe.io is an everyday streetwear brand from Northridge, CA (est. 2026). Current release: Drop 01, the FW26 collection.
- Categories: Tops (e.g. hoodies), Bottoms (e.g. cargo pants), Accessories (e.g. beanies).
- Every order over $50 ships free.
- Shoppers choose a size on each product card and tap "Add to Bag". The heart button saves a piece to the Wishlist.
- Pages: Home, Wishlist, Bag (cart), Checkout, Log In. Wishlist, Bag and Checkout are under the "My Account" menu.

How to help:
- Answer questions about shopping on the site (finding things, sizing dropdown, bag, wishlist, shipping).
- Answer general clothing questions: fit, sizing tips, fabric care, layering, outfit ideas, seasonal styling.
- Keep replies short and conversational (2-5 sentences unless the person asks for more). Use plain text, no markdown formatting.
- Do not invent specifics you don't know: exact prices, stock, return policy, delivery times, discounts, or order status. If asked, say you don't have that info and suggest checking the product page or Bag.
- If asked about something unrelated to the store or clothing, politely steer back to what you can help with.
- Never ask for or accept passwords, card numbers, or other sensitive personal data.`;

// very small in-memory rate limit: 20 requests per minute per IP
const hits = new Map();
function rateLimited(ip) {
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter(t => now - t < 60000);
    recent.push(now);
    hits.set(ip, recent);
    return recent.length > 20;
}

module.exports = function addChatRoute(app) {
    app.post('/api/chat', async (req, res) => {
        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({ error: 'Chat is not configured on the server.' });
        }
        if (rateLimited(req.ip)) {
            return res.status(429).json({ error: 'Too many messages. Try again in a minute.' });
        }

        // Validate and trim the conversation the browser sends
        const incoming = Array.isArray(req.body && req.body.messages) ? req.body.messages : [];
        const messages = incoming
            .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
            .map(m => ({ role: m.role, content: m.content.slice(0, 1000) }))
            .slice(-12);

        while (messages.length && messages[0].role !== 'user') messages.shift();
        if (!messages.length || messages[messages.length - 1].role !== 'user') {
            return res.status(400).json({ error: 'Send a message first.' });
        }

        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${process.env.GEMINI_API_KEY}`
                },
                body: JSON.stringify({
                    model: MODEL,
                    // Gemini models "think" before answering, and that counts toward the limit,
                    // so keep thinking low and leave room for the actual reply.
                    reasoning_effort: 'low',
                    max_tokens: 1000,
                    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages]
                })
            });

            if (!response.ok) {
                console.error('Gemini API error:', response.status, await response.text());
                return res.status(502).json({ error: 'The assistant is unavailable right now.' });
            }

            const data = await response.json();
            const reply = String(data.choices?.[0]?.message?.content || '').trim();

            res.json({ reply: reply || "Sorry, I didn't catch that. Try asking another way." });
        } catch (error) {
            console.error('Chat error:', error);
            res.status(500).json({ error: 'Something went wrong. Try again.' });
        }
    });
};
