import test from 'node:test';
import assert from 'node:assert/strict';
import {runBenchmark} from '../src/benchmark.mjs';
test('every check passes, and no check is a repeat of another with different numbers',()=>{
 const r=runBenchmark();
 assert.deepEqual(r.cases.filter(c=>!c.passed),[]);assert.ok(r.total>=30);
 assert.equal(new Set(r.cases.map(c=>c.label.replace(/\d+/g,'#'))).size,r.total);
 assert.equal(r.categories.reduce((n,c)=>n+c.total,0),r.total);
});
