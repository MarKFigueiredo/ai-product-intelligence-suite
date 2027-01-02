#!/usr/bin/env node
import {Server} from '@modelcontextprotocol/sdk/server/index.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {tools,VERSION} from './core.mjs';
import {createErpAdapter} from './adapter.mjs';
const sandbox=createErpAdapter({principal:{subject:'local-stdio',tenant:'demo-tenant',role:'reviewer'}});
const server=new Server({name:'erp-intelligence-mcp',version:VERSION},{capabilities:{tools:{}}});
server.setRequestHandler(ListToolsRequestSchema,async()=>({tools}));
server.setRequestHandler(CallToolRequestSchema,async req=>{
 try{const data=sandbox.call(req.params.name,req.params.arguments??{});return {content:[{type:'text',text:JSON.stringify(data,null,2)}],structuredContent:data};}
 catch(e){return {isError:true,content:[{type:'text',text:String(e.message)}]};}
});
await server.connect(new StdioServerTransport());
