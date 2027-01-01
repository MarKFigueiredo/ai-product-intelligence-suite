import {createErpAdapter} from './adapter.mjs';
import {tools,VERSION} from './core.mjs';
import {demoEvidence,evidenceCatalog} from './evidence.mjs';
import {runControlCase,controlCatalog} from './controls.mjs';
// Current clients send the version with every request. Older clients open with "initialize".
const MODERN='2026-07-28',LEGACY=['2025-11-25','2025-06-18','2025-03-26'];
export const SUPPORTED=[MODERN,...LEGACY];
// Two more tools with fixed fictional cases. Each accepts one value from a closed list.
const fixedCase=(name,description,key,allowed,run)=>({run:args=>{if(!args||Object.keys(args).join()!==key||!allowed.includes(args[key]))throw Error('invalid_arguments');return run(args[key])},
 tool:{name,description,inputSchema:{type:'object',properties:{[key]:{type:'string',enum:allowed}},required:[key],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}}});
const CASES=[fixedCase('evaluate_erp_demo','Review fictional records of one ERP, with the source field of each value and the findings. No real data or writes.','connector',evidenceCatalog().map(p=>p.connector),demoEvidence),
 fixedCase('evaluate_accounting_control','Run one fictional bank, journal or purchasing control and return its evidence and findings. No real data or writes.','case_id',controlCatalog().map(c=>c.id),runControlCase)];
export const hostedTools=[...tools,...CASES.map(c=>c.tool)];
const MAX_BYTES=16000,PREFIX='io.modelcontextprotocol/',serverInfo={name:'erp-intelligence-sandbox',version:VERSION};
async function readBounded(req){
 if(!req.body)return '';
 const reader=req.body.getReader(),decoder=new TextDecoder();let text='',size=0;
 while(true){const {done,value}=await reader.read();if(done)return text+decoder.decode();size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();return null}text+=decoder.decode(value,{stream:true});}
}
export async function handleErpMcp(req,env){
 if(req.method!=='POST')return new Response('Method not allowed',{status:405,headers:{allow:'POST'}});
 const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
 const origin=req.headers.get('origin');
 if(origin&&origin!==new URL(req.url).origin)return json({error:'Origin not allowed'},403);
 let input;
 try{const raw=await readBounded(req);if(raw===null)return json({error:'Request too large'},413);input=JSON.parse(raw);}catch{return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400);}
 if(!input||Array.isArray(input)||input.jsonrpc!=='2.0'||typeof input.method!=='string')return json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request'}},400);
 if(!Object.hasOwn(input,'id'))return new Response(null,{status:202});
 const error=(code,message,status=200,data)=>json({jsonrpc:'2.0',id:input.id,error:{code,message,...(data?{data}:{})}},status);
 const header=name=>req.headers.get(name),inBody=input.params?._meta?.[PREFIX+'protocolVersion'],inHeader=header('mcp-protocol-version');
 const requested=inBody??inHeader,modern=inBody!==undefined||inHeader===MODERN;
 if(requested!==null&&requested!==undefined&&!SUPPORTED.includes(requested))return error(-32022,'Unsupported protocol version',400,{supported:SUPPORTED,requested});
 if(modern){
  const expected=[['MCP-Protocol-Version',inBody],['Mcp-Method',input.method],...(input.method==='tools/call'?[['Mcp-Name',input.params?.name]]:[])];
  const wrong=expected.find(([name,value])=>value===undefined||header(name)!==value);
  if(wrong)return error(-32020,'Header mismatch: '+wrong[0],400);
 }
 const reply=(result,cache)=>json({jsonrpc:'2.0',id:input.id,result:modern?{resultType:'complete',...result,...(cache?{ttlMs:3600000,cacheScope:'public'}:{}),_meta:{[PREFIX+'serverInfo']:serverInfo}}:result});
 if(input.method==='server/discover')return reply({supportedVersions:SUPPORTED,capabilities:{tools:{}}},true);
 if(input.method==='initialize'&&!modern){const asked=input.params?.protocolVersion;return reply({protocolVersion:LEGACY.includes(asked)?asked:LEGACY[0],capabilities:{tools:{}},serverInfo});}
 if(input.method==='tools/list')return reply({tools:hostedTools},true);
 if(input.method!=='tools/call')return error(-32601,'Method not found',modern?404:200);
 const user=header('oai-authenticated-user-id'),email=header('oai-authenticated-user-email');
 if(!user||!env.AI_ALLOWED_EMAIL||email?.toLowerCase()!==env.AI_ALLOWED_EMAIL.toLowerCase())return error(-32001,'Owner authentication required');
 try{const name=input.params?.name,args=input.params?.arguments??{},fixed=CASES.find(c=>c.tool.name===name);const data=fixed?fixed.run(args):createErpAdapter({principal:{subject:user,tenant:'demo-tenant',role:'reviewer'}}).call(name,args);return reply({content:[{type:'text',text:JSON.stringify(data,null,2)}],structuredContent:data});}
 catch(e){return reply({isError:true,content:[{type:'text',text:String(e.message)}]});}
}
