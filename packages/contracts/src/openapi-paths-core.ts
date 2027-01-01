import type { HttpMethod, PathSpec } from "./openapi-types";

export const CORE_OPENAPI_PATHS: Record<
  string,
  Partial<Record<HttpMethod, PathSpec>>
> = {
  "/.well-known/oauth-authorization-server": {
    get: {
      method: "get",
      auth: "none",
      response: "AuthorizationServerMetadata",
    },
  },
  "/.well-known/oauth-protected-resource": {
    get: {
      method: "get",
      auth: "none",
      response: "ProtectedResourceMetadata",
    },
  },
  "/.well-known/oauth-protected-resource/mcp": {
    get: {
      method: "get",
      auth: "none",
      response: "ProtectedResourceMetadata",
    },
  },
  "/metrics": {
    get: {
      method: "get",
      auth: "admin",
      response: "Metrics",
      responseContentType: "text/plain",
    },
  },
  "/oauth/authorize": {
    get: {
      method: "get",
      auth: "none",
      query: "OAuthAuthorizeRequest",
      response: "OAuthAuthorizeResponse",
      status: 302,
    },
    post: {
      method: "post",
      auth: "none",
      request: "OAuthAuthorizeRequest",
      requestContentType: "application/x-www-form-urlencoded",
      response: "OAuthAuthorizeResponse",
      status: 302,
    },
  },
  "/oauth/token": {
    post: {
      method: "post",
      auth: "none",
      request: "OAuthTokenRequest",
      requestContentType: "application/x-www-form-urlencoded",
      response: "OAuthTokenResponse",
    },
  },
  "/oauth/register": {
    post: {
      method: "post",
      auth: "none",
      request: "OAuthClientRegistrationRequest",
      response: "OAuthClientRegistrationResponse",
      status: 201,
    },
  },
  "/oauth/revoke": {
    post: {
      method: "post",
      auth: "none",
      request: "OAuthRevocationRequest",
      requestContentType: "application/x-www-form-urlencoded",
      response: "OAuthRevocationResponse",
    },
  },
  "/api/oauth/consent": {
    get: {
      method: "get",
      auth: "session",
      query: "ConsentInspectRequest",
      response: "ConsentInspectResponse",
    },
    post: {
      method: "post",
      auth: "session",
      request: "ConsentDecisionRequest",
      response: "ConsentDecisionResponse",
    },
  },
  "/api/oauth/consent/approve": {
    post: {
      method: "post",
      auth: "session",
      request: "ConsentApproveRequest",
      response: "ConsentApproveResponse",
    },
  },
  "/api/oauth/consent/deny": {
    post: {
      method: "post",
      auth: "session",
      request: "ConsentDenyRequest",
      response: "ConsentDenyResponse",
    },
  },
  "/api/healthz": { get: { method: "get", auth: "none", response: "Health" } },
  "/api/readyz": { get: { method: "get", auth: "none", response: "Ready" } },
  "/api/auth/session": {
    get: { method: "get", auth: "session", response: "Session" },
    post: {
      method: "post",
      auth: "none",
      request: "SessionCreate",
      response: "Session",
      status: 201,
    },
    delete: { method: "delete", auth: "session", response: "Session" },
  },
  "/api/auth/csrf": {
    get: { method: "get", auth: "session", response: "Csrf" },
  },
  "/api/credentials": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      response: "CredentialList",
    },
    post: {
      method: "post",
      auth: "session_or_bearer",
      request: "CredentialCreate",
      response: "CredentialCreatedOnce",
      status: 201,
    },
  },
  "/api/credentials/{id}": {
    get: { method: "get", auth: "session_or_bearer", response: "Credential" },
    delete: {
      method: "delete",
      auth: "session_or_bearer",
      response: "CredentialRevoked",
    },
  },
  "/api/credentials/{id}/config": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      response: "CredentialConfig",
    },
    put: {
      method: "put",
      auth: "session_or_bearer",
      request: "CredentialConfigUpdate",
      response: "CredentialConfig",
    },
  },
  "/api/libraries/{canonicalId}": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      query: "LibraryQuery",
      response: "VesselAnswer",
    },
  },
  "/api/libraries/{canonicalId}/dependents": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      query: "DependentsQuery",
      response: "VesselAnswer",
    },
  },
  "/api/catalog/{owner}/{name}": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      query: "LibraryQuery",
      response: "VesselAnswer",
    },
  },
  "/api/catalog/{owner}/{name}/dependents": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      query: "DependentsQuery",
      response: "VesselAnswer",
    },
  },
  "/api/search": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      query: "SearchQuery",
      response: "VesselAnswer",
    },
  },
  "/api/composition/resolve": {
    post: {
      method: "post",
      auth: "session_or_bearer",
      request: "CompositionResolveRequest",
      response: "VesselAnswer",
    },
  },
  "/api/upgrade/guide": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      query: "UpgradeGuideQuery",
      response: "VesselAnswer",
    },
  },
  "/api/upgrade/plan-preview": {
    post: {
      method: "post",
      auth: "session_or_bearer",
      request: "PlanPreviewRequest",
      response: "VesselAnswer",
    },
  },
  "/api/jobs": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      query: "JobListQuery",
      response: "JobList",
    },
    post: {
      method: "post",
      auth: "session_or_bearer",
      request: "JobCreate",
      response: "Job",
      status: 201,
    },
  },
  "/api/jobs/{id}": {
    get: { method: "get", auth: "session_or_bearer", response: "Job" },
  },
  "/api/usage": {
    get: { method: "get", auth: "session_or_bearer", response: "Usage" },
  },
  "/mcp": {
    post: {
      method: "post",
      auth: "bearer",
      request: "McpRequest",
      response: "McpResponse",
    },
  },
};
