import {
  OAUTH_BEARER_METHODS,
  OAUTH_CODE_CHALLENGE_METHODS,
  OAUTH_GRANT_TYPES,
  OAUTH_RESPONSE_MODES,
  OAUTH_RESPONSE_TYPES,
  OAUTH_REVOCATION_ENDPOINT_AUTH_METHODS,
  OAUTH_SCOPES,
  OAUTH_TOKEN_ENDPOINT_AUTH_METHODS,
} from "../constants";
import { arr, boolean, integer, obj, str } from "./helpers";

const scopeArray = () => arr({ type: "string", enum: [...OAUTH_SCOPES] });

export const oauthSchemas: Record<string, unknown> = {
  ProtectedResourceMetadata: obj(
    {
      resource: str({ format: "uri" }),
      authorization_servers: arr(str({ format: "uri" }), { minItems: 1 }),
      scopes_supported: scopeArray(),
      bearer_methods_supported: arr({
        type: "string",
        enum: [...OAUTH_BEARER_METHODS],
      }),
      resource_name: str(),
      resource_documentation: str(),
      tls_client_certificate_bound_access_tokens: boolean(),
    },
    [
      "resource",
      "authorization_servers",
      "scopes_supported",
      "bearer_methods_supported",
    ],
  ),
  AuthorizationServerMetadata: obj(
    {
      issuer: str({ format: "uri" }),
      authorization_endpoint: str({ format: "uri" }),
      token_endpoint: str({ format: "uri" }),
      registration_endpoint: str({ format: "uri" }),
      revocation_endpoint: str({ format: "uri" }),
      response_types_supported: arr({
        type: "string",
        enum: [...OAUTH_RESPONSE_TYPES],
      }),
      response_modes_supported: arr({
        type: "string",
        enum: [...OAUTH_RESPONSE_MODES],
      }),
      grant_types_supported: arr({
        type: "string",
        enum: [...OAUTH_GRANT_TYPES],
      }),
      code_challenge_methods_supported: arr({
        type: "string",
        enum: [...OAUTH_CODE_CHALLENGE_METHODS],
      }),
      token_endpoint_auth_methods_supported: arr({
        type: "string",
        enum: [...OAUTH_TOKEN_ENDPOINT_AUTH_METHODS],
      }),
      revocation_endpoint_auth_methods_supported: arr({
        type: "string",
        enum: [...OAUTH_REVOCATION_ENDPOINT_AUTH_METHODS],
      }),
      client_id_metadata_document_supported: boolean(),
      authorization_response_iss_parameter_supported: boolean(),
      scopes_supported: scopeArray(),
      documentation: str(),
    },
    [
      "issuer",
      "authorization_endpoint",
      "token_endpoint",
      "response_types_supported",
      "grant_types_supported",
      "code_challenge_methods_supported",
      "token_endpoint_auth_methods_supported",
      "revocation_endpoint_auth_methods_supported",
      "client_id_metadata_document_supported",
      "authorization_response_iss_parameter_supported",
      "scopes_supported",
    ],
  ),
  OAuthAuthorizeRequest: obj(
    {
      response_type: { const: "code" },
      client_id: str({ minLength: 1 }),
      redirect_uri: str({ format: "uri" }),
      code_challenge: str({ minLength: 1 }),
      code_challenge_method: { const: "S256" },
      scope: str({
        description:
          "Space-delimited subset of mcp:read mcp:code; mcp:code requires mcp:read.",
      }),
      state: str(),
      resource: str({ format: "uri" }),
    },
    [
      "response_type",
      "client_id",
      "redirect_uri",
      "code_challenge",
      "code_challenge_method",
    ],
    { additionalProperties: false },
  ),
  OAuthAuthorizeResponse: obj(
    {
      status: {
        type: "string",
        enum: ["redirect", "consent_required", "sign_in_required", "error"],
      },
      redirect_url: str({ format: "uri" }),
      request_id: str(),
      error: str(),
    },
    ["status"],
  ),
  OAuthTokenRequest: obj(
    {
      grant_type: {
        type: "string",
        enum: ["authorization_code", "refresh_token"],
      },
      client_id: str({ minLength: 1 }),
      code: str(),
      redirect_uri: str({ format: "uri" }),
      code_verifier: str({ minLength: 43 }),
      refresh_token: str(),
      resource: str({ format: "uri" }),
      scope: str(),
    },
    ["grant_type", "client_id"],
    {
      additionalProperties: false,
      oneOf: [
        {
          required: ["code", "redirect_uri", "code_verifier"],
          properties: { grant_type: { const: "authorization_code" } },
        },
        {
          required: ["refresh_token"],
          properties: { grant_type: { const: "refresh_token" } },
        },
      ],
    },
  ),
  OAuthTokenResponse: obj(
    {
      access_token: str(),
      token_type: { const: "Bearer" },
      expires_in: integer({ minimum: 1 }),
      refresh_token: str(),
      scope: str(),
      resource: str({ format: "uri" }),
    },
    ["access_token", "token_type", "expires_in", "scope"],
  ),
  OAuthRevocationRequest: obj(
    {
      token: str({ minLength: 1 }),
      token_type_hint: {
        type: "string",
        enum: ["access_token", "refresh_token"],
      },
      client_id: str({ minLength: 1 }),
    },
    ["token", "client_id"],
    { additionalProperties: false },
  ),
  OAuthRevocationResponse: obj(
    {
      revoked: boolean(),
      token_type_hint: str(),
    },
    ["revoked"],
  ),
  OAuthClientRegistrationRequest: obj(
    {
      client_name: str({ minLength: 1 }),
      redirect_uris: arr(str({ format: "uri" }), { minItems: 1 }),
      grant_types: arr({
        type: "string",
        enum: [...OAUTH_GRANT_TYPES],
      }),
      response_types: arr({
        type: "string",
        enum: [...OAUTH_RESPONSE_TYPES],
      }),
      token_endpoint_auth_method: { const: "none" },
      scope: str(),
      client_uri: str({ format: "uri" }),
      logo_uri: str({ format: "uri" }),
      contacts: arr(str()),
      software_id: str(),
      software_version: str(),
    },
    ["client_name", "redirect_uris"],
    { additionalProperties: false },
  ),
  OAuthClientRegistrationResponse: obj(
    {
      client_id: str(),
      client_id_issued_at: integer(),
      client_name: str(),
      redirect_uris: arr(str({ format: "uri" })),
      grant_types: arr(str()),
      response_types: arr(str()),
      token_endpoint_auth_method: { const: "none" },
      registration_kind: {
        type: "string",
        enum: ["dcr", "cimd", "pre_registered"],
      },
      scope: str(),
    },
    [
      "client_id",
      "client_id_issued_at",
      "client_name",
      "redirect_uris",
      "grant_types",
      "response_types",
      "token_endpoint_auth_method",
    ],
  ),
  OAuthErrorResponse: obj(
    {
      error: str(),
      error_description: str(),
      error_uri: str({ format: "uri" }),
      state: str(),
    },
    ["error"],
  ),
  OAuthAuthorizationCodeTokenRequest: obj(
    {
      grant_type: { const: "authorization_code" },
      client_id: str({ minLength: 1 }),
      code: str({ minLength: 1 }),
      redirect_uri: str({ format: "uri" }),
      code_verifier: str({ minLength: 43 }),
      resource: str({ format: "uri" }),
    },
    ["grant_type", "client_id", "code", "redirect_uri", "code_verifier"],
    { additionalProperties: false },
  ),
  OAuthRefreshTokenRequest: obj(
    {
      grant_type: { const: "refresh_token" },
      client_id: str({ minLength: 1 }),
      refresh_token: str({ minLength: 1 }),
      resource: str({ format: "uri" }),
      scope: str(),
    },
    ["grant_type", "client_id", "refresh_token"],
    { additionalProperties: false },
  ),
};
