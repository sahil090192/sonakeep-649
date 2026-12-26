import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import worker, { monthly } from './worker.mjs';
import { history, latest, validDate } from './providers.mjs';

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
const request = path => new Request('https://example.test/'+path);
function setup() {
  const kv = new Map();
  return { GOLD_API_KEY:'test', HISTORY_START:'1995-01-01',
    PRICES: {get:async(k,type)=>type==='json'?JSON.parse(kv.get(k)??'null'):kv.get(k),
      put:async(k,v)=>kv.set(k,v)} };
}
const iso = t => new Date(t).toISOString().slice(0,10);
const start = Date.parse(iso(now)+'T00:15:00Z');
const live = {symbol:'XAU',currency:'USD',updatedAt:new Date(start).toISOString(),price:2400};
const fx = date => ['AED','INR'].map(quote=>({base:'USD',quote,date,rate:quote==='INR'?82:3.6725}));

test('snapshot and bulk history share four upstream calls across 100 readers',async t=>{
  const env=setup();
  const f=t.mock.method(globalThis,'fetch',async(url,opts)=>{
    assert.equal(url.searchParams.has('api_key'),false);
    if(url.pathname==='/history') {
      assert.equal(opts.headers['x-api-key'],'test');
      assert.equal(url.searchParams.get('aggregation'),'avg');
      assert.equal(+url.searchParams.get('endTimestamp'),Date.parse(iso(now))/1000-1);
      return Response.json([{day:iso(now-day)+' 00:00:00',avg_price:'2300.000000'}]);
    }
    assert.deepEqual(opts.headers,{});
    if(url.pathname==='/price/XAU') return Response.json(live);
    assert.equal(url.hostname,'api.frankfurter.dev');
    return Response.json(fx(url.searchParams.get('to')));
  });
  await worker.scheduled({scheduledTime:start},env);
  for(let i=0;i<100;i++){
    const body=await (await worker.fetch(request('latest'),env)).json();
    assert.equal(body.previous.oz,2300);
    assert.equal(body.quote.INR,82);
  }
  for (const [path,status] of [['latest?key=x',400],['1985-01-01',404],['2024-02-30',400],['2000-01-01',404]])
    assert.equal((await worker.fetch(request(path),env)).status,status);
  assert.equal(f.mock.callCount(),4);
});
test('bad gold or FX cannot pass validation',async t=>{
  assert.ok(validDate('2024-02-29') && !validDate('2023-02-29'));
  let data, rates=fx(iso(start));
  t.mock.method(globalThis,'fetch',async url=>Response.json(url.pathname==='/v2/rates'?rates:data));
  for(const patch of [{price:0},{symbol:'XAG'},{price:'350'},{currency:'EUR'},{updatedAt:'1995-01-01'}]){
    data={...live,...patch};
    await assert.rejects(latest(start));
  }
  data=live;
  for(const patch of [{date:'1990-01-01'},{base:'EUR'},{rate:0},{quote:'GBP'}]){
    rates=[{...fx(iso(start))[0],...patch}];
    await assert.rejects(latest(start));
  }
  rates=fx('2000-02-29');
  const row={day:'2000-02-29',avg_price:300};
  for(data of [[],[row,row],[{...row,day:'2000-03-01'}],[{...row,avg_price:-1}]])
    await assert.rejects(history('test','2000-02-01','2000-02-29'));
});
test('archive failure retains live prices and cursor, missing key skips history',async t=>{
  const env=setup();
  const f=t.mock.method(globalThis,'fetch',async url=>{
    if(url.pathname==='/history')return new Response(null,{status:429});
    return Response.json(url.pathname==='/price/XAU'?live:fx(url.searchParams.get('to')));
  });
  await assert.rejects(worker.scheduled({scheduledTime:start},env));
  assert.equal((await worker.fetch(request('latest'),env)).status,200);
  assert.equal(await env.PRICES.get('xau-v2:cursor'),undefined);
  delete env.GOLD_API_KEY;
  await worker.scheduled({scheduledTime:start},env);
  assert.equal(f.mock.callCount(),6);
});
test('monthly averages pair same-day FX, ignore other months and require coverage',async t=>{
  const env=setup(), rows={};
  const first=Date.parse('2000-09-01');
  for(let i=0;i<12;i++){
    const timestamp=first+i*day;
    rows[iso(timestamp)]={oz:i%2?400:300, INR:i%2?50:40, timestamp};
  }
  rows['2000-10-01']=quote;
  assert.equal(monthly(rows,'2000-09','2000-09-12'),undefined);
  await env.PRICES.put('xau-v2:2000',JSON.stringify(rows));
  t.mock.method(globalThis,'fetch',async url=>worker.fetch(new Request(url),env));
  const q=await app.getHistoricalGoldRate('2000-09-30','INR',true);
  close(q.rates['22K'],16000/31.1034768*.916);
  close(q.receiptExchange.INR,45);
  close(q.exchange.INR,16000/350);
  await assert.rejects(app.getHistoricalGoldRate('2000-09-30','INR'));
  await assert.rejects(app.getHistoricalGoldRate('2000-09-30','AED',true));
  assert.equal(app.localize({...packet,quote:{...quote,AED:undefined}},'AED'),null);
});
test('local quote preserves 24K, normalizes purity once and hides market moves',()=>{
  for(const x of ['0','1e4','-2','10,000','3.456','.','NaN','']) assert.equal(app.parseLocalRate(x,1),null);
  const perGram=app.parseLocalRate('100000',10);
  const q=app.manualQuote({perGram,savedAt:now});
  close(q.rates['24K'],10000);
  close(q.rates['22K'],10000*.916/.999);
  assert.equal(q.dailyChange,undefined);
  assert.equal(app.manualQuote({perGram:-5,savedAt:now}),null);
  assert.equal(app.manualQuote(),null);
});
test('sparse currencies average matched dates only, below threshold remains unavailable',()=>{
  const rows={};
  for(let i=1;i<=13;i++){
    const key='1995-01-'+String(i).padStart(2,'0');
    rows[key]={oz:i===13?500:400, INR:i<=12?32:undefined, AED:i<=11?3.67:undefined};
  }
  const q=monthly(rows,'1995-01','1995-02-01');
  close(q.oz*q.INR,400*32);
  assert.equal(q.AED,undefined);
});
test('reject ambiguous timestamps and malformed decimal strings from history',async t=>{
  let row;
  t.mock.method(globalThis,'fetch',async url=>Response.json(url.pathname==='/v2/rates'?fx('2024-01-02'):[row]));
  for(row of [{day:'2024-01-02 04:00:00',avg_price:'2100'}, {day:'2024-01-02',avg_price:'2100 USD'}])
    await assert.rejects(history('test','2024-01-01','2024-01-31'));
});
test('exclude the preceding business day supplied for New Year without carrying FX forward',async t=>{
  t.mock.method(globalThis,'fetch',async url=>Response.json(url.pathname==='/v2/rates'
    ? [...fx('1989-12-29'),fx('1990-01-02')[1]]
    : [{day:'1990-01-01',avg_price:399},{day:'1990-01-02',avg_price:400}]));
  const rows=await history('test','1990-01-01','1990-01-02');
  assert.equal(rows['1990-01-01'].INR,undefined);
  assert.equal(rows['1990-01-02'].INR,82);
  assert.equal(rows['1990-01-02'].AED,undefined);
});
