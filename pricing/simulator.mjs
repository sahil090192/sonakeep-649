// iOS simulator only. The public Worker never allows demand-driven provider calls.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { DAY, date, history, validDate } from './providers.mjs';
import worker from './worker.mjs';

// Node 20 fetch ignores HTTPS_PROXY. Use Expo's locked HTTP client in the
// simulator process only. EnvHttpProxyAgent also respects NO_PROXY.
if (process.env.HTTPS_PROXY || process.env.https_proxy) {
  const requireExpo = createRequire(new URL('../expo/package.json', import.meta.url));
  const { EnvHttpProxyAgent, setGlobalDispatcher } = requireExpo('undici');
  setGlobalDispatcher(new EnvHttpProxyAgent());
}

const port = Number(process.argv[2]);
const cache = new URL('./.cache/', import.meta.url);
const pending = new Map();
let calls = [];
let key;
try {
  key = readFileSync(new URL('./.dev.vars', import.meta.url),'utf8')
    .match(/^GOLD_API_KEY=(.+)$/m)?.[1].trim();
} catch { /* Current prices work without a history key. */ }

const store = new Map();
const PRICES = {
  get: async (id, type) => type === 'json' ? JSON.parse(store.get(id) ?? 'null') : store.get(id),
  put: async (id, value) => store.set(id, value),
};
const env = { PRICES, GOLD_API_KEY: key, HISTORY_START: '1990-01-01' };
const refresh = () => worker.scheduled({ scheduledTime: Date.now() }, { PRICES })
  .catch(() => console.warn('Live pricing unavailable. You can still set a local rate under Rates.'));
let spot = refresh();
setInterval(() => { spot = refresh(); }, 1800000);

async function loadYear(year) {
  const yesterday = date(Date.now()-DAY);
  const end = [year+'-12-31', yesterday].sort()[0];
  if (end < year+'-01-01') return;
  const id = 'xau-v2:'+year;
  const file = new URL('xau-v2-'+year+'-'+end+'.json',cache);
  try {
    const data = await readFile(file,'utf8');
    JSON.parse(data);
    store.set(id,data);
    return;
  } catch { /* First request or unreadable cache. */ }
  calls = calls.filter(time => Date.now()-time < 3600000);
  if (calls.length >= 8) throw Error('Local history budget reached');
  calls.push(Date.now());
  const data = JSON.stringify(await history(key,year+'-01-01',end));
  store.set(id,data);
  await mkdir(cache,{ recursive:true, mode:0o700 });
  const tmp = new URL(file.href+'.'+process.pid);
  await writeFile(tmp,data,{ mode:0o600 });
  await rename(tmp,file);
}

createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' || req.headers.origin || req.headers.host !== '127.0.0.1:'+port)
      return res.writeHead(403).end();
    const path = req.url.slice(1);
    const day = path.startsWith('month/') ? path.slice(6)+'-01' : path;
    if (path === 'latest') await spot;
    if (key && validDate(day) && day >= env.HISTORY_START && day < date(Date.now())) {
      const year = day.slice(0,4);
      if (!pending.has(year)) pending.set(year, loadYear(year).finally(()=>pending.delete(year)));
      await pending.get(year);
    }
    const reply = await worker.fetch(new Request('http://127.0.0.1'+req.url), env);
    res.writeHead(reply.status, Object.fromEntries(reply.headers));
    res.end(await reply.text());
  } catch {
    res.writeHead(503).end();
  }
}).listen(port, '127.0.0.1');
