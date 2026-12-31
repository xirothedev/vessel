import { describe, expect, test } from "bun:test";
import {
  CREDENTIAL_KINDS,
  CREDENTIAL_MODES,
  OAUTH_SCOPES,
  OPENAPI_SCHEMAS,
  REST_SCOPES,
} from "../src/index";
import type {
  AuthorizationServerMetadata,
  ConsentApproveRequest,
  ConsentApproveResponse,
  ConsentDenyRequest,
  ConsentDenyResponse,
  ConsentInspectRequest,
  ConsentInspectResponse,
  CredentialConfig,
  CredentialCreate,
  CredentialList,
  CredentialRevoked,
  CredentialSummary,
  CredentialToolConfig,
  Csrf,
  OAuthAuthorizeRequest,
  OAuthClientRegistrationRequest,
  OAuthClientRegistrationResponse,
  OAuthRevocationRequest,
  OAuthTokenRequest,
  OAuthTokenResponse,
  ProtectedResourceMetadata,
  Session,
  SessionCreate,
  TenantSettingsPolicy,
} from "../src/index";

describe("auth and OAuth contracts", () => {
  test("scopes and credential constants", () => {
    expect(OAUTH_SCOPES).toEqual(["mcp:read", "mcp:code"]);
    expect(REST_SCOPES).toEqual(["api:read", "api:write", "admin"]);
    expect(CREDENTIAL_KINDS).toEqual([
      "api_token",
      "mcp_credential",
      "mcp_oauth_grant",
    ]);
    expect(CREDENTIAL_MODES).toEqual(["direct", "code"]);
    expect(OPENAPI_SCHEMAS.CredentialToolConfig).toBeTruthy();
    expect(OPENAPI_SCHEMAS.ProtectedResourceMetadata).toBeTruthy();
    expect(OPENAPI_SCHEMAS.AuthorizationServerMetadata).toBeTruthy();
    expect(OPENAPI_SCHEMAS.TenantSettingsPolicy).toBeTruthy();
    expect(OPENAPI_SCHEMAS.OAuthTokenRequest).toBeTruthy();
    expect(OPENAPI_SCHEMAS.OAuthRevocationRequest).toBeTruthy();
  });

  test("credential, session, OAuth, consent, and policy TS shapes", () => {
    const toolConfig: CredentialToolConfig = {
      allowlist: ["search"],
      experimental: [],
      allExperimental: false,
    };
    const credential: CredentialSummary = {
      id: "cred_1",
      kind: "mcp_credential",
      label: "ci",
      prefix: "vsc_abc",
      scopes: ["mcp:read"],
      mode: "direct",
      toolConfig,
      createdAt: "2026-01-01T00:00:00Z",
    };
    const list: CredentialList = { requestId: "r1", credentials: [credential] };
    const create: CredentialCreate = { kind: "api_token", label: "local" };
    const config: CredentialConfig = {
      credentialId: credential.id,
      kind: credential.kind,
      scopes: credential.scopes,
      updatedAt: credential.createdAt,
      effectiveTools: ["resolve-library-id", "query-docs"],
      mode: "direct",
      toolConfig,
    };
    const revoked: CredentialRevoked = {
      credentialId: "cred_1",
      revoked: true,
      revokedAt: "2026-01-01T00:00:00Z",
    };
    const session: Session = {
      ok: true,
      session: { kind: "cookie", csrfRequired: true },
    };
    const sessionCreate: SessionCreate = { mode: "password" };
    const csrf: Csrf = { ok: true, csrf: "token" };
    const authorize: OAuthAuthorizeRequest = {
      response_type: "code",
      client_id: "client",
      redirect_uri: "http://127.0.0.1:3000/callback",
      code_challenge: "challenge",
      code_challenge_method: "S256",
    };
    const token: OAuthTokenRequest = {
      grant_type: "authorization_code",
      client_id: "client",
      code: "code",
      redirect_uri: "http://127.0.0.1:3000/callback",
      code_verifier: "v".repeat(43),
    };
    const tokenResponse: OAuthTokenResponse = {
      access_token: "vso_token",
      token_type: "Bearer",
      expires_in: 900,
      refresh_token: "vsr_token",
      scope: "mcp:read",
    };
    const revoke: OAuthRevocationRequest = {
      token: "vso_token",
      client_id: "client",
    };
    const register: OAuthClientRegistrationRequest = {
      client_name: "agent",
      redirect_uris: ["http://127.0.0.1:3000/callback"],
      token_endpoint_auth_method: "none",
    };
    const registerResponse: OAuthClientRegistrationResponse = {
      client_id: "client",
      client_id_issued_at: 1,
      client_name: "agent",
      redirect_uris: ["http://127.0.0.1:3000/callback"],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
    const inspect: ConsentInspectRequest = { request_id: "req_1" };
    const inspectResponse: ConsentInspectResponse = {
      request_id: "req_1",
      client_id: "client",
      client_name: "agent",
      redirect_uri: "http://127.0.0.1:3000/callback",
      redirect_origin: "http://127.0.0.1:3000",
      response_type: "code",
      scopes: ["mcp:read"],
      requested_scopes: ["mcp:read"],
      mode: "direct",
      effective_tool_config: toolConfig,
      default_tools: ["resolve-library-id", "query-docs"],
      permitted_tools: ["resolve-library-id", "query-docs"],
      effective_tools: ["resolve-library-id", "query-docs"],
      read_only: true,
      expires_at: "2026-01-01T00:00:00Z",
    };
    const approve: ConsentApproveRequest = { request_id: "req_1" };
    const approveResponse: ConsentApproveResponse = {
      decision: "approved",
      redirect_url: "http://127.0.0.1:3000/callback?code=x",
      request_id: "req_1",
    };
    const deny: ConsentDenyRequest = { request_id: "req_1" };
    const denyResponse: ConsentDenyResponse = {
      decision: "denied",
      redirect_url: "http://127.0.0.1:3000/callback?error=access_denied",
      request_id: "req_1",
    };
    const policy: TenantSettingsPolicy = {
      oauthEnabled: true,
      apiKeysEnabled: true,
      codeModeEnabled: true,
      experimentalEnabled: false,
      allowedTools: ["search"],
    };
    const resourceMetadata: ProtectedResourceMetadata = {
      resource: "https://vessel.example/mcp",
      authorization_servers: ["https://vessel.example"],
      scopes_supported: ["mcp:read", "mcp:code"],
      bearer_methods_supported: ["header"],
    };
    const asMetadata: AuthorizationServerMetadata = {
      issuer: "https://vessel.example",
      authorization_endpoint: "https://vessel.example/oauth/authorize",
      token_endpoint: "https://vessel.example/oauth/token",
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      scopes_supported: ["mcp:read", "mcp:code"],
    };
    expect(list.credentials[0].id).toBe("cred_1");
    expect(create.kind).toBe("api_token");
    expect(config.mode).toBe("direct");
    expect(revoked.revoked).toBe(true);
    expect(session.session?.csrfRequired).toBe(true);
    expect(sessionCreate.mode).toBe("password");
    expect(csrf.csrf).toBe("token");
    expect(authorize.code_challenge_method).toBe("S256");
    expect(token.grant_type).toBe("authorization_code");
    expect(tokenResponse.token_type).toBe("Bearer");
    expect(revoke.client_id).toBe("client");
    expect(register.token_endpoint_auth_method).toBe("none");
    expect(registerResponse.token_endpoint_auth_method).toBe("none");
    expect(inspect.request_id).toBe("req_1");
    expect(inspectResponse.read_only).toBe(true);
    expect(approve.request_id).toBe("req_1");
    expect(approveResponse.decision).toBe("approved");
    expect(deny.request_id).toBe("req_1");
    expect(denyResponse.decision).toBe("denied");
    expect(policy.oauthEnabled).toBe(true);
    expect(resourceMetadata.scopes_supported).toEqual(["mcp:read", "mcp:code"]);
    expect(asMetadata.issuer).toBe("https://vessel.example");
  });
});
