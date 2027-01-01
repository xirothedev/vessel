import { arr, boolean, obj, ref, str } from "./helpers";

const consentInspectResponse = obj(
  {
    request_id: str(),
    client_id: str(),
    client_name: str(),
    redirect_uri: str({ format: "uri" }),
    redirect_origin: str(),
    response_type: str(),
    scopes: arr(str()),
    requested_scopes: arr(str()),
    mode: ref("CredentialMode"),
    requested_tool_config: ref("CredentialToolConfig"),
    effective_tool_config: ref("CredentialToolConfig"),
    permitted_tools: arr(str()),
    default_tools: arr(str()),
    effective_tools: arr(str()),
    tenant_id: { anyOf: [{ type: "string" }, { type: "null" }] },
    tenant_name: str(),
    read_only: boolean(),
    expires_at: str(),
  },
  [
    "request_id",
    "client_id",
    "client_name",
    "redirect_uri",
    "redirect_origin",
    "response_type",
    "scopes",
    "requested_scopes",
    "mode",
    "effective_tool_config",
    "permitted_tools",
    "default_tools",
    "effective_tools",
    "read_only",
    "expires_at",
  ],
);

export const consentSchemas: Record<string, unknown> = {
  ConsentInspectRequest: obj(
    {
      request_id: str({ minLength: 1 }),
    },
    ["request_id"],
    { additionalProperties: false },
  ),
  ConsentInspectResponse: consentInspectResponse,
  ConsentInspect: consentInspectResponse,
  ConsentApproveRequest: obj(
    {
      request_id: str({ minLength: 1 }),
      mode: ref("CredentialMode"),
      scopes: arr(str()),
      tool_config: ref("ToolConfigInput"),
      csrf_token: str(),
    },
    ["request_id"],
    { additionalProperties: false },
  ),
  ConsentApproveResponse: obj(
    {
      decision: { const: "approved" },
      redirect_url: str({ format: "uri" }),
      request_id: str(),
    },
    ["decision", "redirect_url", "request_id"],
  ),
  ConsentDenyRequest: obj(
    {
      request_id: str({ minLength: 1 }),
      reason: str(),
      csrf_token: str(),
    },
    ["request_id"],
    { additionalProperties: false },
  ),
  ConsentDenyResponse: obj(
    {
      decision: { const: "denied" },
      redirect_url: str({ format: "uri" }),
      request_id: str(),
    },
    ["decision", "redirect_url", "request_id"],
  ),
  ConsentDecisionRequest: obj(
    {
      action: { type: "string", enum: ["approve", "deny"] },
      request_id: str({ minLength: 1 }),
      mode: ref("CredentialMode"),
      scopes: arr(str()),
      tool_config: ref("ToolConfigInput"),
      reason: str(),
      csrf_token: str(),
    },
    ["action", "request_id"],
    { additionalProperties: false },
  ),
  ConsentDecisionResponse: obj(
    {
      decision: { type: "string", enum: ["approved", "denied"] },
      redirect_url: str({ format: "uri" }),
      request_id: str(),
      code: str(),
      state: str(),
      iss: str(),
    },
    ["decision", "redirect_url", "request_id"],
  ),
};
