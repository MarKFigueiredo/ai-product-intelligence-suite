import test from 'node:test';
import assert from 'node:assert/strict';
import {runBenchmark} from '../src/benchmark.mjs';
test('all 106 synthetic controls pass',()=>{const result=runBenchmark();assert.equal(result.total,106);assert.equal(result.passed,106);assert.equal(new Set(result.cases.map(c=>c.id)).size,106)});
