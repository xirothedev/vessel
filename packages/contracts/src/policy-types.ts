import type { CredentialMode } from "./constants";

export interface CredentialToolConfig {
  allowlist: string[];
  experimental: string[];
  allExperimental: boolean;
}

export interface TenantSettingsPolicy {
  oauthEnabled: boolean;
  apiKeysEnabled: boolean;
  codeModeEnabled: boolean;
  experimentalEnabled: boolean;
  allowedTools: string[];
  allowedExperimentalTools?: string[];
  allowedScopes?: string[];
  allowedModes?: CredentialMode[];
  dcrEnabled?: boolean;
  registrationEnabled?: boolean;
  maxCredentialsPerTenant?: number;
  maxToolAllowlist?: number;
}

export type EligibilityPolicy = TenantSettingsPolicy;
export type PolicyCaps = TenantSettingsPolicy;
export type CredentialEligibility = TenantSettingsPolicy;

export interface TenantSettings extends TenantSettingsPolicy {
  updatedAt?: string;
  updatedBy?: string;
  policy?: TenantSettingsPolicy;
}
export type Settings = TenantSettings;
export type AdminSettings = Settings;
