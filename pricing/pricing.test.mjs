import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import worker, { normalize, validDate } from './worker.mjs';

const ts = createRequire(new URL('../expo/package.json', import.meta.url))('typescript');
const storage = new Map();
const modules = {
  '@react-native-async-storage/async-storage': {
    getItem: async k => storage.get(k), setItem: async (k,v) => storage.set(k,v),
    removeItem: async k => storage.delete(k),
  },
};
for (const name of ['constants/goldData','config/runtime','utils/calculations','utils/goldRateService']) {
  const source = readFileSync(new URL('../expo/' + name + '.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  } }).outputText;
  const exports = {};
  new Function('require','exports','process',js)(id => modules[id], exports,
    { env: { EXPO_PUBLIC_PRICING_ORIGIN: 'https://example.test' } });
  modules['@/' + name] = exports;
}
const calc = modules['@/utils/calculations'];
const app = modules['@/utils/goldRateService'];
const now = Date.now();
const day = 86400000;
const quote = { oz: 3110.34768, INR: 80, AED: 3.67, timestamp: now };
const packet = { quote, expires: now + day, previous: { ...quote, INR: 79, timestamp: now-day } };
const item = { status:'active', weight:10, weightUnit:'grams', purity:'22K', purchasePrice: 60000, purchaseCurrency:'INR' };
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-6, a+' vs '+b);

test('accept old and reciprocal prices, reject malformed data', () => {
  for (const v of [350,1000,12000]) close(normalize({XAU:1/v,INR:40,AED:3.67},now).oz,v);
  for (const v of [0,-1,NaN,Infinity,'350',undefined]) {
    assert.throws(()=>normalize({USDXAU:v,INR:40,AED:3.67},now));
  }
  assert.throws(()=>normalize({XAU:1/350,USDXAU:900,INR:40,AED:3.67},now));
  assert.throws(()=>normalize({USDXAU:900},now));
  assert.ok(validDate('2024-02-29') && !validDate('2023-02-29'));
});
test('net fineness, troy units and prior close include FX changes', () => {
  const local = app.localize(packet,'INR');
  close(calc.getItemCurrentValue(item,'INR',local.rates),73280);
  close(calc.getItemDailyChange(item,'INR',local.dailyChange),916);
  close(calc.getItemCurrentValue({...item,weightUnit:'ounces',weight:1,purity:'18K'},'USD',app.localize(packet,'USD').rates),quote.oz*.75);
  close(app.localize(packet,'AED').rates['22K'], 100*.916*3.67);
  assert.equal(app.localize({...packet,previous:undefined},'INR').dailyChange,undefined);
});
test('missing, legacy and sold pieces never inflate gains', () => {
  const rates=app.localize(packet,'INR').rates;
  const result=calc.coveredReturn([item,{...item,status:'sold'}, {...item,purchasePrice:0},
    {...item,purchaseCurrency:undefined}], 'INR', rates);
  assert.equal(result.count,1);
  close(result.gain,13280);
  assert.equal(calc.basisIn(item,'USD'),null);
  close(calc.basisIn({...item,purchaseFx:{INR:60,USD:1,AED:3.67}},'USD'),1000);
  assert.equal(calc.formatCurrency(calc.getItemCurrentValue(item,'INR'),'INR'),'—');
});
test('license and request scope fail closed without provider traffic',async t=>{
  const f=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected provider call')});
  const request=path=>new Request('https://example.test/'+path);
  assert.equal((await worker.fetch(request('latest'),{})).status,403);
  await assert.rejects(worker.scheduled({},{}));
  const env={RIGHTS_APPROVED:'yes',RIGHTS_UNTIL:'2099-01-01',HISTORY_START:'1990-01-01',PRICES:{get:async k=>k==='latest'?quote:null}};
  for (let [path,status] of [['latest',200],['latest?key=x',400],['1985-01-01',404],['2024-02-30',400],['2020-01-01',404]])
    assert.equal((await worker.fetch(request(path),env)).status,status);
  assert.equal(f.mock.callCount(),0);
});
test('offline, same-day cache, concurrent history, timestamp mismatch and revocation',async t=>{
  storage.clear();
  let response;
  const f=t.mock.method(globalThis,'fetch',async()=>{if (!response) throw Error('offline');return response()});
  await assert.rejects(app.getGoldRates());
  response=()=>Response.json(packet);
  await Promise.all([app.getGoldRates(),app.getGoldRates()]);
  await app.getGoldRates();
  assert.equal(f.mock.callCount(),2);
  await assert.rejects(app.getHistoricalGoldRate('2000-03-31','USD'));
  const old={...quote,oz:350,INR:40,timestamp:Date.parse('2000-03-31T23:59:59Z')};
  response=()=>Response.json({quote:old,expires:now+day});
  const history=()=>app.getHistoricalGoldRate('2000-03-31','INR');
  await Promise.all([history(),history()]);
  close((await history()).rates['22K'],350/31.1034768*.916*40);
  assert.equal(f.mock.callCount(),4);
  storage.clear();
  response=()=>Response.json({quote:{...quote,timestamp:now-day},expires:now+day});
  await app.getGoldRates();
  response=null;
  assert.equal((await app.getGoldRates()).quote.timestamp,now-day);
  response=()=>new Response(null,{status:403});
  await assert.rejects(app.getGoldRates());
  assert.equal(storage.size,0);
});
test('scheduled hourly snapshot and bulk backfill serve many users with two upstream calls',async t=>{
  const kv = new Map();
  const iso = t => new Date(t).toISOString().slice(0,10);
  const start = Date.parse(iso(now)+'T00:15:00Z');
  const env={RIGHTS_APPROVED:'yes',RIGHTS_UNTIL:'2099-01-01',HISTORY_START:'1990-01-01',METAL_KEY:'test',
    PRICES:{ get:async(k,type)=>type==='json'?JSON.parse(kv.get(k)??'null'):kv.get(k),put:async(k,v)=>kv.set(k,v) }};
  const f=t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(opts.headers['X-API-KEY'],'test');
    assert.equal(url.searchParams.has('api_key'),false);
    const rates={USDXAU:2400,AED:3.6725,INR:82};
    if(url.pathname.endsWith('latest')) return Response.json({base:'USD',success:true,timestamp:start/1000,rates});
    const first=url.searchParams.get('start_date'),last=url.searchParams.get('end_date');
    assert.equal(Date.parse(last)-Date.parse(first),364*day);
    return Response.json({base:'USD',success:true,start_date:first,end_date:last,rates:{[last]:rates}});
  });
  await worker.scheduled({scheduledTime:start},env);
  for(let i=0;i<100;i++){
    const result=await worker.fetch(new Request('https://example.test/latest'),env);
    const body=await result.json();
    assert.equal(body.previous.oz,2400);
    assert.equal(body.quote.INR,82);
  }
  assert.equal(f.mock.callCount(),2);
});
test('month selection uses the last available close in that month only',async t=>{
  const rows={'2000-09-29':{...quote,timestamp:Date.parse('2000-09-29T23:59:59Z')},'2000-10-02':quote};
  const env={RIGHTS_APPROVED:'yes',RIGHTS_UNTIL:'2099-01-01',HISTORY_START:'1990-01-01',
    PRICES:{get:async()=>rows}};
  t.mock.method(globalThis,'fetch',async url=>worker.fetch(new Request(url),env));
  const q=await app.getHistoricalGoldRate('2000-09-30','INR',true);
  assert.equal(q.lastUpdated.slice(0,10),'2000-09-29');
  await assert.rejects(app.getHistoricalGoldRate('2000-09-30','INR'));
  await assert.rejects(app.getHistoricalGoldRate('2000-08-31','INR',true));
});
