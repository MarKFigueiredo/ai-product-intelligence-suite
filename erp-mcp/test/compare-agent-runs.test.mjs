import test from 'node:test';
import assert from 'node:assert/strict';
import {compareAgentRuns} from '../src/compare-agent-runs.mjs';
import {MODELS} from '../src/agent.mjs';
const run=(model,task,version,passed=true,cost=.001)=>({model:MODELS[model],task,version,passed,estimated_usd:cost,latency_ms:1000,checks:[]});
test('paired comparison matches task and agent version, excludes unmatched cases and preserves unknown costs',()=>{
 const r=compareAgentRuns([run('nano','invoice','v4'),run('mini','invoice','v4',false,null),run('mini','bank','v3'),run('nano','bank','v4')]);
 assert.equal(r.pairs,1);assert.equal(r.unpaired.length,2);assert.equal(r.outcomes.nano_only,1);assert.equal(r.mini.estimated_cost_usd,null);assert.equal(r.nano.pass_rate,1);
});
test('paired comparison refuses ambiguous duplicate runs and cannot fabricate empty results',()=>{
 const a=run('nano','invoice','v4');assert.throws(()=>compareAgentRuns([a,a]),/Duplicate/);const empty=compareAgentRuns([]);assert.equal(empty.pairs,0);assert.equal(empty.nano.pass_rate,null);assert.equal(empty.nano.estimated_cost_usd,null);
});
