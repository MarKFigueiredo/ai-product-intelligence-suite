import {createErpAdapter} from './adapter.mjs';
import {tools} from './core.mjs';
import {demoEvidence,evidenceCatalog} from './evidence.mjs';
import {runControlCase,controlCatalog} from './controls.mjs';
const demoTool={name:'evaluate_erp_demo',description:'Evaluate fictional canonical ERP evidence and deterministic review findings for a supported connector. No real data or writes.',inputSchema:{type:'object',properties:{connector:{type:'string',enum:evidenceCatalog().map(p=>p.connector)}},required:['connector'],additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}};
const controlTool={name:'evaluate_accounting_control',description:'Evaluate a fixed fictional accounting control case with deterministic evidence and review results. No real data or writes.',inputSchema:{type:'object',properties:{case_id:{type:'string',enum:controlCatalog().map(x=>x.id)}},required:['case_id'],additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}};
export async function handleErpMcp(req,env){
 if(req.method!=='POST')return new Response('Method not allowed',{status:405});
 const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
 let input;
 try{const raw=await req.text();if(raw.length>16000)return json({error:'Request too large'},413);input=JSON.parse(raw);}catch{return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400);}
 if(!input||Array.isArray(input)||input.jsonrpc!=='2.0'||typeof input.method!=='string')return json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request'}},400);
 const reply=result=>json({jsonrpc:'2.0',id:input.id??null,result});
 const error=(code,message)=>json({jsonrpc:'2.0',id:input.id??null,error:{code,message}});
 if(input.method==='server/discover')return reply({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
 if(input.method==='initialize')return reply({protocolVersion:input.params?.protocolVersion||'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'erp-intelligence-sandbox',version:'0.7.0'}});
 if(input.method==='notifications/initialized')return new Response(null,{status:204});
 if(input.method==='tools/list')return reply({tools:[...tools,demoTool,controlTool]});
 if(input.method!=='tools/call')return error(-32601,'Method not found');
 const user=req.headers.get('oai-authenticated-user-id'),email=req.headers.get('oai-authenticated-user-email');
 if(!user||!env.AI_ALLOWED_EMAIL||email?.toLowerCase()!==env.AI_ALLOWED_EMAIL.toLowerCase())return error(-32001,'Owner authentication required');
 try{const a=input.params?.arguments??{};if(input.params?.name===controlTool.name){if(Object.keys(a).join(',')!=='case_id'||!controlCatalog().some(c=>c.id===a.case_id))throw Error('invalid_arguments');const data=runControlCase(a.case_id);return reply({content:[{type:'text',text:JSON.stringify(data,null,2)}],structuredContent:data});}if(input.params?.name===demoTool.name){if(Object.keys(a).join(',')!=='connector')throw Error('invalid_arguments');const data=demoEvidence(a.connector);return reply({content:[{type:'text',text:JSON.stringify(data,null,2)}],structuredContent:data});}const data=createErpAdapter({principal:{subject:user,tenant:'demo-tenant',role:'reviewer'}}).call(input.params?.name,input.params?.arguments??{});return reply({content:[{type:'text',text:JSON.stringify(data,null,2)}],structuredContent:data});}
 catch(e){return reply({isError:true,content:[{type:'text',text:String(e.message)}]});}
}
