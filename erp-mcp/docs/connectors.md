# Enterprise connector onboarding · v0.5
Seven limited read-only adapters. No vendor partnership/certification or live customer integration is asserted. The standalone MCP connector process is separate from the fictional ERP demo and never falls back to fictional records. The browser only probes connectivity and returns count, status and latency, not ERP records.
## Setup
1. Create a test tenant or use an authorized vendor sandbox, with a least-privilege read-only identity. Follow the vendor's official authentication flow; the gateway consumes pre-acquired bearer tokens, not passwords, client secrets or refresh tokens.
2. Keep tokens in the environment or secret manager. Set ERP_LOCAL_TENANT to the exact tenant scope and ERP_ALLOW_LOCAL_DATA=true only for an authorized local MCP client. The token must be restricted on the vendor side to the relevant company, folder or subsidiary.
3. Set ERP_CONNECTIONS_JSON using only administrator-reviewed configuration. Each connector contains a tenant, enabled flag, and provider endpoint parameters. No arbitrary hosts, methods, query or SQL are accepted.
4. Run `npm run connectors` as a separate stdio MCP server. `get_erp_connections` shows configuration readiness, `read_erp_sample` returns the bounded projected provider response only when explicitly enabled. `read_sage_x3_vendor_demo` checks the GraphQL root type on Sage's documented unauthenticated demo, without reading any business records.
5. The Work site can run a metadata-only probe after the owner signs in. Hosted configured reads additionally require ERP_CONNECTORS_ENABLED=true and ERP_HOSTED_TENANT. Store keys through Sites secrets, never in the browser or Git. There is no automatic forwarding to the AI Agent Lab.
## Example configuration
All values below are placeholders; replace with sandbox IDs. Tokens are separate variables.
```json
{
 "sage-x3":{"tenant":"demo-company","enabled":true,"endpoint":"https://api.example-sagex3.com/v1/service/X3CLOUDV2_SEED/api","folder":"X3PRD_SEED"},
 "sage-intacct":{"tenant":"demo-company","enabled":true,"record_id":"11"},
 "business-central":{"tenant":"demo-company","enabled":true,"tenant_id":"00000000-0000-0000-0000-000000000001","environment":"Sandbox","company_id":"00000000-0000-0000-0000-000000000002","record_id":"00000000-0000-0000-0000-000000000003"},
 "dynamics-finance":{"tenant":"demo-company","enabled":true,"origin":"https://sandbox.operations.dynamics.com","company_code":"DEMO"},
 "sap-s4":{"tenant":"demo-company","enabled":true,"origin":"https://sandbox.s4hana.cloud.sap","company_code":"DEMO"},
 "netsuite":{"tenant":"demo-company","enabled":true,"origin":"https://0000000-sb1.suitetalk.api.netsuite.com","record_id":"11"},
 "oracle-fusion":{"tenant":"demo-company","enabled":true,"origin":"https://sandbox.oraclecloud.com","record_id":"11"}
}
```
## Scope and limitations
The X3 connector implements one bounded business partner query using GraphQL with a fixed folder header; a public vendor schema connectivity probe is also available. Intacct implements AR invoice read over REST v1 using a pre-acquired OAuth token. Business Central, F&O, S/4HANA, NetSuite and Fusion implement the initial operation in the catalog. No vendor-specific write, data migration, arbitrary search, OAuth refresh or customer registration flow is implemented. No raw records are exposed by the web probe; the local opt-in MCP projects only selected fields. A configured state is not a verified connection. Vendor schema versions, company permission assignments, authentication issuance and all financial semantics require testing against the customer's sandbox. Responses are bounded and first-page only.
Vendor official documentation links are in the connector catalog. For on-prem/custom endpoints, do not broaden the host policy. Add a dedicated organization-approved private tunnel or adapter after security review.

## v0.6 — canonical evidence and authentication lifecycle
The Evidence Lab uses seven intentionally synthetic projected datasets with the same normalizeEvidence and reviewEvidence functions used by read_erp_evidence on the opt-in local MCP server. Each field identifies its vendor field and record ID. Nulls, unimplemented fields, invalid formats, date order and potential duplicate identifiers are explicit. An amount is never summed across currencies or combined with a net/gross amount of another type. A batch never represents an entire ledger. The hosted MCP has evaluate_erp_demo only (synthetic); Work probes return aggregate finding counts, not real records. The browser allows session-only human dispositions and JSON export.
 
Bearer mode supports an optional ERP_<PROVIDER>_TOKEN_EXPIRES_AT ISO 8601 timestamp; configured tokens must be refreshed externally. For Business Central, set the connection's auth_mode to entra_client_credentials, a UUID tenant_id, and server-only ERP_BC_CLIENT_ID / ERP_BC_CLIENT_SECRET. The connector validates its request before sending a fixed tenant-scoped Entra token request, obtains a short-lived access token, and uses it only for that one read. No arbitrary scope, password grant, client-supplied token endpoint, or browser credential fields. See [Microsoft service authentication](https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/administration/administration-center-api).
 
Sage Intacct's documented refresh flow can return a replacement refresh token. Automatic rotation is deliberately not enabled without a durable encrypted vault, concurrency control and authorized tenant; see [Sage OAuth](https://developer.sage.com/intacct/docs/1/sage-intacct-rest-api/authorization-and-security/oauth2). Sage X3 and other providers still require externally obtained tokens. No live authenticated vendor test has been performed.
