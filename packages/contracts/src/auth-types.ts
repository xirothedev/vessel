import type { CredentialKind, CredentialMode } from "./constants";
import type { CredentialToolConfig } from "./policy-types";

export interface CredentialSummary {
  id: string;
  kind: CredentialKind;
  label: string;
  prefix: string;
  scopes: string[];
  mode?: CredentialMode | null;
  toolConfig?: CredentialToolConfig | null;
  effectiveTools?: string[];
  clientId?: string | null;
  clientName?: string | null;
  resource?: string | null;
  createdAt: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
  expiresAt?: string | null;
  status?: "active" | "revoked" | "expired";
}
export type Credential = CredentialSummary;

export interface CredentialList {
  requestId?: string;
  credentials: CredentialSummary[];
}

export interface CredentialCreate {
  kind: CredentialKind;
  label: string;
  scopes?: string[];
  mode?: CredentialMode;
  toolConfig?: Partial<CredentialToolConfig>;
  expiresAt?: string | null;
}

export interface CredentialCreatedOnce {
  requestId?: string;
  credential: CredentialSummary;
  secretOnce: string;
}

export interface CredentialConfig {
  credentialId: string;
  kind: CredentialKind;
  mode: CredentialMode;
  scopes: string[];
  toolConfig: CredentialToolConfig;
  effectiveTools: string[];
  updatedAt: string;
}
type ConfigFields = Pick<CredentialConfig, "mode" | "scopes"> & {
  toolConfig: Partial<CredentialToolConfig>;
};
export type CredentialConfigUpdate = {
  [K in keyof ConfigFields]: Pick<ConfigFields, K> & Partial<ConfigFields>;
}[keyof ConfigFields] & { csrf_token?: string };

export interface CredentialRevoked {
  requestId?: string;
  credentialId: string;
  kind?: CredentialKind;
  revoked: boolean;
  revokedAt: string;
}

export interface SessionInfo {
  kind: "cookie" | "implicit" | "anonymous";
  csrfRequired: boolean;
  principalSubject?: string;
  tenantId?: string | null;
  role?: string;
  scopes?: string[];
  expiresAt?: string | null;
}
export interface Session {
  ok: boolean;
  requestId?: string;
  session?: SessionInfo;
  kind?: "cookie" | "implicit" | "anonymous";
  csrfRequired?: boolean;
  loggedOut?: boolean;
}
export interface SessionCreate {
  mode?: "password" | "implicit" | "session";
  email?: string;
  password?: string;
  returnTo?: string;
  csrfToken?: string;
}
export interface Csrf {
  ok: boolean;
  csrf: string;
  requestId?: string;
  headerName?: string;
  expiresAt?: string;
}
