// Pure/synthetic ledger checks only. No account data or inference.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { summarizeUsage, sanitizeCodexLimits, sanitizeCodexActivity } from './usage-summary.mjs';
import { createUsageLog } from './companion-usage.mjs';
import { createCompanionServer } from './companion-server.mjs';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';

const now = new Date('2026-12-10T12:00:00Z');
const row = (provider, input, output, usd = null, extra = {}) => ({ provider, model: 'gpt-6-luna', purpose: 'answer', timestamp: now.toISOString(),
  usage: { inputTokens: input, outputTokens: output, totalTokens: input === null || output === null ? null : input + output }, cost: { usd }, ...extra });
const calls = [row('codex',1000,200), row('openrouter',10,2,0,{timestamp:'2026-12-09T23:59:59Z',model:'free-test'}),
  row('nvidia',null,4,null,{model:'nvidia-test'}), row('codex',50,10,null,{model:'codex/builtin-image-generation',purpose:'scene_image',imagesGenerated:1}),
  row('PRIVATE_PROVIDER',1,1,null,{model:'private-model',prompt:'PRIVATE_BOOK_TEXT',traceId:'PRIVATE_TRACE',bookId:'PRIVATE_BOOK'})];
const report = summarizeUsage(calls,now);
assert.equal(report.all.attempts,5); assert.equal(report.today.attempts,4);
assert.equal(report.all.inputTokens,1061); assert.equal(report.all.outputTokens,217); assert.equal(report.all.totalTokens,1274);
assert.equal(report.all.missingTokenCalls,1); assert.equal(report.all.reportedCostUsd,0,'known provider zero remains known');
assert.equal(report.today.reportedCostUsd,null,'missing costs never become zero'); assert.equal(report.all.unknownCostCalls,4);
assert.equal(report.all.imagesReceived,1); assert.equal(report.all.apiScenario.usd,0.0002); assert.equal(report.all.apiScenario.eligibleCalls,1);
assert.ok(!JSON.stringify(report).includes('PRIVATE_')); assert.ok(!JSON.stringify(report).includes('private-model'));
assert.equal(summarizeUsage([],now).all.apiScenario.usd,null);
assert.equal(summarizeUsage([row('codex',300000,1000)],now).all.apiScenario.usd,0.06075,'published long-context multipliers apply only to illustrative API scenario');
const newer = row('codex',1000,200,null,{model:'gpt-5.6-luna'});
assert.equal(summarizeUsage([newer],now).all.apiScenario.usd,0.00044);
assert.equal(summarizeUsage([row('chatgpt',1000,200),newer],now).all.apiScenario.usd,0.00064,'historical and current model rates remain distinct');
assert.equal(summarizeUsage([newer],now).all.reportedCostUsd,null,'illustrative price is never a reported charge');
assert.deepEqual(summarizeUsage([newer],now).all.apiScenario.rates.map(rate=>rate.model),['gpt-5.6-luna']);
const limits = sanitizeCodexLimits({ rateLimits: { primary: { usedPercent: 0, windowDurationMins: 300, resetsAt: 1900000000 }, secondary: { usedPercent: 105, windowDurationMins: null, resetsAt: null }, credits: { balance:'PRIVATE' } } });
assert.equal(limits[0].primary.usedPercent,0); assert.equal(limits[0].secondary.usedPercent,105,'preserve reported over-limit usage rather than silently clamping data');
assert.deepEqual(sanitizeCodexLimits({rateLimits:{primary:{usedPercent:-1}}}),[]);
assert.deepEqual(sanitizeCodexActivity({summary:{lifetimeTokens:0,private:'PRIVATE'}}),{lifetimeTokens:0});

const directory=await mkdtemp(join(tmpdir(),'taleaura-usage-check-'));
assert.ok(resolve(directory).startsWith(resolve(tmpdir())+sep));
try {
  const ledger=await createUsageLog({directory});
  const id=await ledger.start({traceId:'synthetic-trace',attempt:1,provider:'codex',model:'gpt-6-luna'});
  await ledger.response(id,'codex',null,{usage:{input_tokens:1000,output_tokens:200,total_tokens:1200}});
  await ledger.finish(id,{validation:'accepted'});
  assert.equal(ledger.summary().all.totalTokens,1200); assert.equal(ledger.summary().all.reportedCostUsd,null);
  let cliStarts=0;
  const server=await createCompanionServer({provider:'nvidia'}, {usageDirectory:directory,debugDirectory:directory,coverDebugDirectory:directory,
    codex:{spawn:()=>{cliStarts++;throw new Error('must not start inactive CLI');}},
    chatgpt:{storage:{read:async()=>null,write:async()=>{}}}});
  server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${server.address().port}`;
  try {
    const result=await(await fetch(base+'/api/companion/usage?account=1')).json();
    assert.equal(result.all.totalTokens,1200);assert.equal(result.codex.status,'inactive');assert.equal(cliStarts,0);
    assert.ok(!JSON.stringify(result).includes('synthetic-trace'));
    const denied=await new Promise((accept,reject)=>{const req=httpRequest(base+'/api/companion/usage',{headers:{Host:'foreign.test'}},response=>{response.resume();accept(response.statusCode);});req.on('error',reject);req.end();});assert.equal(denied,403);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  console.log('PASS: synthetic usage aggregation, UTC periods/provider groups, partial tokens, known zero versus unknown cost, illustrative text API scenario, sanitized quota windows, inactive CLI/no inference, and metadata-only HTTP summary. Browser and live account usage NOT TESTED.');
}finally{await rm(directory,{recursive:true,force:true});}
