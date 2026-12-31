import { adminSchemas } from "./admin";
import { apiSchemas } from "./api";
import { answerSchemas } from "./answers";
import { authSchemas } from "./auth";
import { compositionSchemas } from "./composition";
import { consentSchemas } from "./consent";
import { coreSchemas } from "./core";
import { oauthSchemas } from "./oauth";
import { policySchemas } from "./policy";

export const OPENAPI_SCHEMAS: Record<string, unknown> = {
  ...coreSchemas,
  ...answerSchemas,
  ...compositionSchemas,
  ...authSchemas,
  ...policySchemas,
  ...oauthSchemas,
  ...consentSchemas,
  ...apiSchemas,
  ...adminSchemas,
};
export const OPENAPI_COMPONENT_SCHEMAS = OPENAPI_SCHEMAS;
export const CONTRACT_SCHEMAS = OPENAPI_SCHEMAS;
