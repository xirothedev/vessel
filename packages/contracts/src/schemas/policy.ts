import { CREDENTIAL_MODES } from "../constants";
import { arr, boolean, integer, nullable, obj, ref, str } from "./helpers";

const policyProperties: Record<string, unknown> = {
  oauthEnabled: boolean(),
  apiKeysEnabled: boolean(),
  codeModeEnabled: boolean(),
  experimentalEnabled: boolean(),
  allowedTools: arr(str()),
  allowedExperimentalTools: nullable(arr(str())),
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
  SettingsUpdate: obj(
    {
      ...policyProperties,
      csrf_token: str(),
      policy: obj(policyProperties, [], {
        minProperties: 1,
        additionalProperties: false,
      }),
    },
    [],
    {
      additionalProperties: false,
      anyOf: [...Object.keys(policyProperties), "policy"].map((field) => ({
        required: [field],
      })),
    },
  ),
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
