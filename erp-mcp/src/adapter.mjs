import {createSandbox,tools} from './core.mjs';
const roleTools={
 reviewer:new Set(tools.map(t=>t.name)),
 reader:new Set(tools.map(t=>t.name).filter(n=>n!=='prepare_correction'))
};
// Trusted identity and tenant scope are supplied by the host, never by tool arguments.
export function createErpAdapter({principal,tenant='demo-tenant',factory=createSandbox}={}){
 if(!principal||typeof principal.subject!=='string'||!principal.subject||principal.tenant!==tenant||!Object.hasOwn(roleTools,principal.role))throw Error('scope_denied');
 if(tenant!=='demo-tenant')throw Error('tenant_not_configured');
 const allowed=roleTools[principal.role],engine=factory();
 return Object.freeze({listTools:()=>tools.filter(t=>allowed.has(t.name)),call:(name,args={})=>{if(!allowed.has(name))throw Error('tool_scope_denied');return engine.call(name,args)}});
}
