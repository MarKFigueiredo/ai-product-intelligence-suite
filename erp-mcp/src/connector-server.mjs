#!/usr/bin/env node
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {VERSION} from './core.mjs';
import {CONNECTORS,connectionStatuses,readConnector,readIntacctDomain} from './connectors.mjs';
import {demoEvidence,normalizeEvidence,reviewEvidence} from './evidence.mjs';
import {runControlCase,controlCatalog} from './controls.mjs';
const schema=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
const ids=CONNECTORS.map(x=>x.id);
const tools=[
 {name:'evaluate_accounting_control',description:'Evaluate a fixed fictional bank, journal or purchasing control case with evidence.',inputSchema:schema({case_id:{type:'string',enum:controlCatalog().map(x=>x.id)}},['case_id']),annotations:{readOnlyHint:true,openWorldHint:false}},
 {name:'read_intacct_domain',description:'Read the exact administrator-configured Sage Intacct AR, AP or GL header. No writes or arbitrary query.',inputSchema:schema({domain:{type:'string',enum:['ar','ap','gl']}},['domain']),annotations:{readOnlyHint:true,openWorldHint:true}},
 {name:'evaluate_erp_demo',description:'Evaluate fictional projected ERP evidence with deterministic traceable review checks.',inputSchema:schema({connector:{type:'string',enum:ids}},['connector']),annotations:{readOnlyHint:true,openWorldHint:false}},
 {name:'read_erp_evidence',description:'Read the administrator-configured bounded sample and return canonical evidence and review findings; no write, no automatic decision.',inputSchema:schema({connector:{type:'string',enum:ids}},['connector']),annotations:{readOnlyHint:true,openWorldHint:true}},
 {name:'get_erp_connections',description:'List configured ERP adapters and readiness without revealing endpoints or secrets.',inputSchema:schema(),annotations:{readOnlyHint:true,openWorldHint:false}},
 {name:'read_erp_sample',description:'Read the administrator-configured bounded ERP sample. No writes or arbitrary query execution.',inputSchema:schema({connector:{type:'string',enum:ids}},['connector']),annotations:{readOnlyHint:true,openWorldHint:true}},
 {name:'read_sage_x3_vendor_demo',description:'Verify the GraphQL root type on Sage’s public demo endpoint. No business records or tenant credentials.',inputSchema:schema(),annotations:{readOnlyHint:true,openWorldHint:true}}
];
const tenant=process.env.ERP_LOCAL_TENANT;
const principal={subject:'local-stdio-operator',tenant,role:'connector_reader',surface:'local'};
const server=new Server({name:'erp-enterprise-connectors',version:VERSION},{capabilities:{tools:{}}});
server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:tools.filter(t=>!['read_erp_sample','read_erp_evidence','read_intacct_domain'].includes(t.name)||process.env.ERP_ALLOW_LOCAL_DATA==='true')}));
server.setRequestHandler(CallToolRequestSchema,async req=>{
 try{const {name,arguments:a={}}=req.params;const keys=Object.keys(a).sort().join(',');let data;
 if(name==='get_erp_connections'&&keys==='')data={connections:connectionStatuses(process.env,principal)};
 else if(name==='read_sage_x3_vendor_demo'&&keys==='')data=await readConnector({id:'sage-x3',principal,mode:'vendor-demo'});
 else if(name==='evaluate_accounting_control'&&keys==='case_id'&&controlCatalog().some(x=>x.id===a.case_id))data=runControlCase(a.case_id);
 else if(name==='read_intacct_domain'&&keys==='domain'&&process.env.ERP_ALLOW_LOCAL_DATA==='true')data=await readIntacctDomain({domain:a.domain,env:process.env,principal});
 else if(name==='evaluate_erp_demo'&&keys==='connector')data=demoEvidence(a.connector);
 else if(name==='read_erp_evidence'&&keys==='connector'&&process.env.ERP_ALLOW_LOCAL_DATA==='true'){const batch=normalizeEvidence(await readConnector({id:a.connector,env:process.env,principal}));data={batch,review:reviewEvidence(batch)};}
 else if(name==='read_erp_sample'&&keys==='connector'&&process.env.ERP_ALLOW_LOCAL_DATA==='true')data=await readConnector({id:a.connector,env:process.env,principal});
 else throw Error('tool_not_allowed');
 return {content:[{type:'text',text:JSON.stringify(data,null,2)}],structuredContent:data};
 }catch(e){return {isError:true,content:[{type:'text',text:String(e.message)}]};}
});
await server.connect(new StdioServerTransport());
