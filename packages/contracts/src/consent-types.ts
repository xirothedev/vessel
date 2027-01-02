import type { CredentialMode } from "./constants";
import type { CredentialToolConfig } from "./policy-types";

export interface ConsentInspectRequest {
  request_id: string;
}
export interface ConsentInspectResponse {
  request_id: string;
  client_id: string;
  client_name: string;
  redirect_uri: string;
  redirect_origin: string;
  response_type: string;
  scopes: string[];
  requested_scopes: string[];
  mode: CredentialMode;
  requested_tool_config?: CredentialToolConfig;
  effective_tool_config: CredentialToolConfig;
  permitted_tools: string[];
  default_tools: string[];
  effective_tools: string[];
  tenant_id?: string | null;
  tenant_name?: string;
  read_only: boolean;
  expires_at: string;
}
export type ConsentInspect = ConsentInspectResponse;

export interface ConsentApproveRequest {
  request_id: string;
  mode?: CredentialMode;
  scopes?: string[];
  tool_config?: Partial<CredentialToolConfig>;
  csrf_token?: string;
}
export interface ConsentApproveResponse {
  decision: "approved";
  redirect_url: string;
  request_id: string;
}
export interface ConsentDenyRequest {
  request_id: string;
  reason?: string;
  csrf_token?: string;
}
export interface ConsentDenyResponse {
  decision: "denied";
  redirect_url: string;
  request_id: string;
}
export interface ConsentDecisionRequest {
  action: "approve" | "deny";
  request_id: string;
  mode?: CredentialMode;
  scopes?: string[];
  tool_config?: Partial<CredentialToolConfig>;
  reason?: string;
  csrf_token?: string;
}
export interface ConsentDecisionResponse {
  decision: "approved" | "denied";
  redirect_url: string;
  request_id: string;
  code?: string;
  state?: string;
  iss?: string;
}
