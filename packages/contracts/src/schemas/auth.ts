import { ALL_SCOPES, CREDENTIAL_KINDS, CREDENTIAL_MODES } from "../constants";
import { arr, boolean, nullable, obj, ref, str } from "./helpers";

const credentialToolConfig = obj(
  {
    allowlist: arr(str()),
    experimental: arr(str()),
    allExperimental: boolean(),
  },
  ["allowlist", "experimental", "allExperimental"],
  { additionalProperties: false },
);

const credentialSummary = obj(
  {
    id: str(),
    kind: { type: "string", enum: [...CREDENTIAL_KINDS] },
    label: str(),
    prefix: str(),
    scopes: arr(str()),
    mode: {
      anyOf: [
        { type: "string", enum: [...CREDENTIAL_MODES] },
        { type: "null" },
      ],
    },
    toolConfig: {
      anyOf: [ref("CredentialToolConfig"), { type: "null" }],
    },
    effectiveTools: arr(str()),
    clientId: nullable(str()),
    clientName: nullable(str()),
    resource: nullable(str()),
    createdAt: str(),
    lastUsedAt: nullable(str()),
    revokedAt: nullable(str()),
    expiresAt: nullable(str()),
    status: { type: "string", enum: ["active", "revoked", "expired"] },
  },
  ["id", "kind", "label", "prefix", "scopes", "createdAt"],
);

export const authSchemas: Record<string, unknown> = {
  CredentialKind: { type: "string", enum: [...CREDENTIAL_KINDS] },
  CredentialMode: { type: "string", enum: [...CREDENTIAL_MODES] },
  CredentialToolConfig: credentialToolConfig,
  ToolConfigInput: { ...credentialToolConfig, required: [] },
  CredentialSummary: credentialSummary,
  Credential: credentialSummary,
  CredentialList: obj(
    {
      requestId: str(),
      credentials: arr(ref("CredentialSummary")),
    },
    ["credentials"],
  ),
  CredentialCreate: obj(
    {
      kind: ref("CredentialKind"),
      label: str({ minLength: 1 }),
      scopes: arr({ type: "string", enum: [...ALL_SCOPES] }),
      mode: ref("CredentialMode"),
      toolConfig: ref("ToolConfigInput"),
      expiresAt: nullable(str()),
    },
    ["kind", "label"],
  ),
  CredentialCreatedOnce: obj(
    {
      requestId: str(),
      credential: ref("CredentialSummary"),
      secretOnce: str(),
    },
    ["credential", "secretOnce"],
  ),
  CredentialConfigUpdate: obj(
    {
      mode: ref("CredentialMode"),
      scopes: arr(str()),
      toolConfig: ref("ToolConfigInput"),
      csrf_token: str(),
    },
    [],
    {
      additionalProperties: false,
      anyOf: ["mode", "scopes", "toolConfig"].map((field) => ({
        required: [field],
      })),
    },
  ),
  CredentialConfig: obj(
    {
      credentialId: str(),
      kind: ref("CredentialKind"),
      mode: ref("CredentialMode"),
      scopes: arr(str()),
      toolConfig: ref("CredentialToolConfig"),
      effectiveTools: arr(str()),
      updatedAt: str(),
    },
    [
      "credentialId",
      "kind",
      "mode",
      "scopes",
      "toolConfig",
      "effectiveTools",
      "updatedAt",
    ],
  ),
  CredentialRevoked: obj(
    {
      requestId: str(),
      credentialId: str(),
      kind: ref("CredentialKind"),
      revoked: boolean(),
      revokedAt: str(),
    },
    ["credentialId", "revoked", "revokedAt"],
  ),
  SessionInfo: obj(
    {
      kind: { type: "string", enum: ["cookie", "implicit", "anonymous"] },
      csrfRequired: boolean(),
      principalSubject: str(),
      tenantId: nullable(str()),
      role: str(),
      scopes: arr(str()),
      expiresAt: nullable(str()),
    },
    ["kind", "csrfRequired"],
  ),
  Session: obj(
    {
      ok: boolean(),
      requestId: str(),
      session: ref("SessionInfo"),
      kind: { type: "string", enum: ["cookie", "implicit", "anonymous"] },
      csrfRequired: boolean(),
      loggedOut: boolean(),
    },
    ["ok"],
  ),
  SessionCreate: obj(
    {
      mode: { type: "string", enum: ["password", "implicit", "session"] },
      email: str(),
      password: str(),
      returnTo: str(),
      csrfToken: str(),
    },
    [],
    { additionalProperties: false },
  ),
  Csrf: obj(
    {
      ok: boolean(),
      csrf: str(),
      requestId: str(),
      headerName: str(),
      expiresAt: str(),
    },
    ["ok", "csrf"],
  ),
};
