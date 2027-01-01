import test from 'node:test';
import assert from 'node:assert/strict';
import {runBenchmark} from '../src/benchmark.mjs';
test('all 100 synthetic controls pass',()=>{const result=runBenchmark();assert.equal(result.total,100);assert.equal(result.passed,100);assert.equal(new Set(result.cases.map(c=>c.id)).size,100)});
