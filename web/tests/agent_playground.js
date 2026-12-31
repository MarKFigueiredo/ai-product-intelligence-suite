'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
for(const edition of ['public','private']){
 const base=path.join(__dirname,'..',edition,'product'),E=require(path.join(base,'playground','engine.js')),bytes=fs.readFileSync(path.join(base,'evaluation','benchmark.json')),b=JSON.parse(bytes),h=crypto.createHash('sha256').update(bytes).digest('hex');
 const clean=E.inspect(b,E.simulation(b,h,'clean'),h);assert.equal(clean.blocked,false);assert.equal(clean.releaseAuthorized,false);assert.equal(clean.eligible.length,6);
 const scope=E.inspect(b,E.simulation(b,h,'scope'),h);assert.equal(scope.concerns.length,1);assert.equal(scope.blocked,true);
 const quote=E.inspect(b,E.simulation(b,h,'citation'),h);assert.equal(quote.excluded.length,1);assert.equal(quote.blocked,true);
 const lineage=E.inspect(b,E.simulation(b,h,'lineage'),h);assert.equal(lineage.stages[0].rows[1].valid,false);assert.equal(lineage.blocked,true);
 const incomplete=E.simulation(b,h,'clean');incomplete.stages.pop();assert.equal(E.inspect(b,incomplete,h).blocked,true);
 const imported=E.simulation(b,h,'clean');imported.mode='api-import';imported.release_authorized=true;assert.equal(E.inspect(b,imported,h).releaseAuthorized,false);
 assert.throws(()=>E.inspect(b,imported,'wrong'),/benchmark/);
 console.log(edition+': agent trace, citation, lineage, missing stage and human gate verified');
}
