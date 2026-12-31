import { CREDENTIAL_MODES } from "../constants";
import { arr, boolean, integer, obj, ref, str } from "./helpers";

const policyProperties: Record<string, unknown> = {
  oauthEnabled: boolean(),
  apiKeysEnabled: boolean(),
  codeModeEnabled: boolean(),
  experimentalEnabled: boolean(),
  allowedTools: arr(str()),
  allowedExperimentalTools: arr(str()),
  allowedScopes: arr(str()),
  allowedModes: arr({ type: "string", enum: [...CREDENTIAL_MODES] }),
  dcrEnabled: boolean(),
  registrationEnabled: boolean(),
  maxCredentialsPerTenant: integer({ minimum: 0 }),
  maxToolAllowlist: integer({ minimum: 0 }),
};
const policyRequired = [
  "oauthEnabled",
  "apiKeysEnabled",
  "codeModeEnabled",
  "experimentalEnabled",
  "allowedTools",
];

export const policySchemas: Record<string, unknown> = {
  TenantSettingsPolicy: obj(policyProperties, policyRequired, {
    additionalProperties: false,
  }),
  EligibilityPolicy: ref("TenantSettingsPolicy"),
  PolicyCaps: ref("TenantSettingsPolicy"),
  CredentialEligibility: ref("TenantSettingsPolicy"),
  Settings: obj(
    {
      ...policyProperties,
      updatedAt: str(),
      updatedBy: str(),
      policy: ref("TenantSettingsPolicy"),
    },
    policyRequired,
  ),
};
