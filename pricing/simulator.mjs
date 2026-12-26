// Simulator only. Bind loopback and use the same cache-only handler as the Worker.
// No local credentials, no user details and no per-request upstream traffic.
import { createServer } from 'node:http';
import worker from './worker.mjs';

const store = new Map();
const env = { PRICES: {
  get: async (key, type) => type === 'json' ? JSON.parse(store.get(key) ?? 'null') : store.get(key),
  put: async (key, value) => store.set(key, value),
} };
const refresh = () => worker.scheduled({ scheduledTime: Date.now() }, env)
  .catch(() => console.warn('Live pricing unavailable. You can still set a local rate under Rates.'));
let pending = refresh();
setInterval(() => { pending = refresh(); }, 1800000);
createServer(async (req, res) => {
  try {
    await pending;
    const reply = await worker.fetch(new Request('http://127.0.0.1'+req.url, { method: req.method }), env);
    res.writeHead(reply.status, Object.fromEntries(reply.headers));
    res.end(await reply.text());
  } catch {
    res.writeHead(503).end();
  }
}).listen(Number(process.argv[2]), '127.0.0.1');
