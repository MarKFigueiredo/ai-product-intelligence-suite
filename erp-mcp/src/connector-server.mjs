#!/usr/bin/env node
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {VERSION} from './core.mjs';
import {CONNECTORS,connectionStatuses,readConnector} from './connectors.mjs';
const schema=(properties={},required=[])=>({type:'object',properties,required,additionalProperties:false});
const ids=CONNECTORS.map(x=>x.id);
const tools=[
 {name:'get_erp_connections',description:'List configured ERP adapters and readiness without revealing endpoints or secrets.',inputSchema:schema(),annotations:{readOnlyHint:true,openWorldHint:false}},
 {name:'read_erp_sample',description:'Read the administrator-configured bounded ERP sample. No writes or arbitrary query execution.',inputSchema:schema({connector:{type:'string',enum:ids}},['connector']),annotations:{readOnlyHint:true,openWorldHint:true}},
 {name:'read_sage_x3_vendor_demo',description:'Verify the GraphQL root type on Sage’s public demo endpoint. No business records or tenant credentials.',inputSchema:schema(),annotations:{readOnlyHint:true,openWorldHint:true}}
];
const tenant=process.env.ERP_LOCAL_TENANT;
const principal={subject:'local-stdio-operator',tenant,role:'connector_reader'};
const server=new Server({name:'erp-enterprise-connectors',version:VERSION},{capabilities:{tools:{}}});
server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:tools.filter(t=>t.name!=='read_erp_sample'||process.env.ERP_ALLOW_LOCAL_DATA==='true')}));
server.setRequestHandler(CallToolRequestSchema,async req=>{
 try{const {name,arguments:a={}}=req.params;const keys=Object.keys(a).sort().join(',');let data;
 if(name==='get_erp_connections'&&keys==='')data={connections:connectionStatuses(process.env,principal)};
 else if(name==='read_sage_x3_vendor_demo'&&keys==='')data=await readConnector({id:'sage-x3',principal,mode:'vendor-demo'});
 else if(name==='read_erp_sample'&&keys==='connector'&&process.env.ERP_ALLOW_LOCAL_DATA==='true')data=await readConnector({id:a.connector,env:process.env,principal});
 else throw Error('tool_not_allowed');
 return {content:[{type:'text',text:JSON.stringify(data,null,2)}],structuredContent:data};
 }catch(e){return {isError:true,content:[{type:'text',text:String(e.message)}]};}
});
await server.connect(new StdioServerTransport());
