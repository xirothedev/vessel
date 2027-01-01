export const ANSWER_SCHEMA_VERSION = "1" as const;
export const ANSWER_SCHEMA_ID = "vessel.answer/v1" as const;
export const PLAN_SCHEMA_VERSION = 1 as const;
export const PLAN_SCHEMA_ID = "vessel.plan/v1" as const;
export const PLAN_PREVIEW_APPLY_AVAILABLE = false as const;
export const MAX_INLINE_FILE_BYTES = 262144;
export const MAX_INLINE_FILES = 64;
export const MAX_INLINE_TOKENS = 100000;

export const ERROR_CODES = {
  invalidArguments: "invalid_arguments",
  invalidLibraryId: "invalid_library_id",
  invalidId: "invalid_id",
  invalidCursor: "invalid_cursor",
  invalidManifest: "invalid_manifest",
  payloadTooLarge: "payload_too_large",
  unsupportedEcosystem: "unsupported_ecosystem",
  workspacePathDenied: "workspace_path_denied",
  notFound: "not_found",
  ambiguousLibrary: "ambiguous_library",
  versionNotFound: "version_not_found",
  sourceNotIndexed: "source_not_indexed",
  preparing: "preparing",
  sourceNotSearchable: "source_not_searchable",
  codeSearchUnavailable: "code_search_unavailable",
  toolDisabled: "tool_disabled",
  unauthorized: "unauthorized",
  forbidden: "forbidden",
  conflict: "conflict",
  queuePaused: "queue_paused",
  queueDraining: "queue_draining",
  queueFull: "queue_full",
  rateLimited: "rate_limited",
  internal: "internal",
  invalidToken: "invalid_token",
  insufficientScope: "insufficient_scope",
  invalidTarget: "invalid_target",
  invalidGrant: "invalid_grant",
  accessDenied: "access_denied",
  invalidScope: "invalid_scope",
  invalidRequest: "invalid_request",
  unsupportedGrantType: "unsupported_grant_type",
  invalidClient: "invalid_client",
  unauthorizedClient: "unauthorized_client",
  serverError: "server_error",
  temporarilyUnavailable: "temporarily_unavailable",
  registrationDisabled: "registration_disabled",
  invalidRedirectUri: "invalid_redirect_uri",
  invalidClientMetadata: "invalid_client_metadata",
} as const;
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export const OAUTH_SCOPES = ["mcp:read", "mcp:code"] as const;
export type OAuthScope = (typeof OAUTH_SCOPES)[number];
export const REST_SCOPES = ["api:read", "api:write", "admin"] as const;
export type RestScope = (typeof REST_SCOPES)[number];
export const ALL_SCOPES = [...REST_SCOPES, ...OAUTH_SCOPES] as const;
export type VesselScope = (typeof ALL_SCOPES)[number];
export const OAUTH_GRANT_TYPES = [
  "authorization_code",
  "refresh_token",
] as const;
export const OAUTH_RESPONSE_TYPES = ["code"] as const;
export const OAUTH_RESPONSE_MODES = ["query"] as const;
export const OAUTH_BEARER_METHODS = ["header"] as const;
export const OAUTH_CODE_CHALLENGE_METHODS = ["S256"] as const;
export const OAUTH_TOKEN_ENDPOINT_AUTH_METHODS = ["none"] as const;
export const OAUTH_REVOCATION_ENDPOINT_AUTH_METHODS = ["none"] as const;
export const DEFAULT_OAUTH_AUTH_CODE_TTL_SECONDS = 60;
export const DEFAULT_OAUTH_ACCESS_TOKEN_TTL_SECONDS = 900;
export const DEFAULT_OAUTH_REFRESH_TOKEN_TTL_SECONDS = 2592000;
export const DEFAULT_OAUTH_CONSENT_TTL_SECONDS = 600;
export const MCP_RESOURCE_PATH = "/mcp" as const;
export const SESSION_COOKIE_NAME = "vessel_session" as const;
export const CSRF_HEADER_NAME = "x-csrf-token" as const;

export const CREDENTIAL_KINDS = [
  "api_token",
  "mcp_credential",
  "mcp_oauth_grant",
] as const;
export type CredentialKind = (typeof CREDENTIAL_KINDS)[number];
export const CREDENTIAL_MODES = ["direct", "code"] as const;
export type CredentialMode = (typeof CREDENTIAL_MODES)[number];

export const CLI_EXIT_CODES = {
  ok: 0,
  internal: 1,
  usage: 2,
  notFound: 3,
  denied: 4,
  conflict: 5,
  unavailable: 6,
} as const;

export const MCP_CODE_MODE_LIMITS = {
  wallMs: 2000,
  cpuMs: 1000,
  memoryMb: 64,
  outputBytes: 65536,
  maxCalls: 64,
} as const;

export const MCP_RESPONSE_BUDGETS = {
  version: 1,
  directBytes: 262144,
  codeBytes: MCP_CODE_MODE_LIMITS.outputBytes,
  baseCost: 1,
  methodCost: 1,
} as const;
