import type { CredentialMode } from "./constants";
import type { CredentialToolConfig } from "./policy-types";

export interface ProtectedResourceMetadata {
  resource: string;
  authorization_servers: string[];
  scopes_supported: string[];
  bearer_methods_supported: string[];
  resource_name?: string;
  resource_documentation?: string;
  tls_client_certificate_bound_access_tokens?: boolean;
}

export interface AuthorizationServerMetadata {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint?: string;
  revocation_endpoint?: string;
  response_types_supported: string[];
  response_modes_supported?: string[];
  grant_types_supported: string[];
  code_challenge_methods_supported: string[];
  token_endpoint_auth_methods_supported: string[];
  revocation_endpoint_auth_methods_supported: string[];
  client_id_metadata_document_supported: boolean;
  authorization_response_iss_parameter_supported: boolean;
  scopes_supported: string[];
  documentation?: string;
}

export interface OAuthAuthorizeRequest {
  response_type: "code";
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  code_challenge_method: "S256";
  scope?: string;
  state?: string;
  resource?: string;
}
export type OAuthAuthorizeQuery = OAuthAuthorizeRequest;
export type OAuthAuthorizeForm = OAuthAuthorizeRequest;
export type OAuthAuthorizePolicy = CredentialToolConfig & {
  mode?: CredentialMode;
};

export interface OAuthAuthorizeResponse {
  status: "redirect" | "consent_required" | "sign_in_required" | "error";
  redirect_url?: string;
  request_id?: string;
  error?: string;
}

export interface OAuthTokenRequest {
  grant_type: "authorization_code" | "refresh_token";
  client_id: string;
  code?: string;
  redirect_uri?: string;
  code_verifier?: string;
  refresh_token?: string;
  resource?: string;
  scope?: string;
}
export type OAuthTokenFormRequest = OAuthTokenRequest;
export interface OAuthAuthorizationCodeTokenRequest {
  grant_type: "authorization_code";
  client_id: string;
  code: string;
  redirect_uri: string;
  code_verifier: string;
  resource?: string;
}
export interface OAuthRefreshTokenRequest {
  grant_type: "refresh_token";
  client_id: string;
  refresh_token: string;
  resource?: string;
  scope?: string;
}
export interface OAuthTokenResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token?: string;
  scope: string;
  resource?: string;
}
export type OAuthTokenFormResponse = OAuthTokenResponse;

export interface OAuthRevocationRequest {
  token: string;
  token_type_hint?: "access_token" | "refresh_token";
  client_id: string;
}
export type OAuthRevokeRequest = OAuthRevocationRequest;
export interface OAuthRevocationResponse {
  revoked: boolean;
  token_type_hint?: string;
}

export interface OAuthClientRegistrationRequest {
  client_name: string;
  redirect_uris: string[];
  grant_types?: string[];
  response_types?: string[];
  token_endpoint_auth_method?: "none";
  scope?: string;
  client_uri?: string;
  logo_uri?: string;
  contacts?: string[];
  software_id?: string;
  software_version?: string;
}
export type OAuthDcrRequest = OAuthClientRegistrationRequest;
export interface OAuthClientRegistrationResponse {
  client_id: string;
  client_id_issued_at: number;
  client_name: string;
  redirect_uris: string[];
  grant_types: string[];
  response_types: string[];
  token_endpoint_auth_method: "none";
  registration_kind?: "dcr" | "cimd" | "pre_registered";
  scope?: string;
}
export type OAuthDcrResponse = OAuthClientRegistrationResponse;

export interface OAuthErrorResponse {
  error: string;
  error_description?: string;
  error_uri?: string;
  state?: string;
}
