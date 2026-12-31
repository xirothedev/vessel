import type { HttpMethod, PathSpec } from "./openapi-types";
import { ADMIN_OPENAPI_PATHS } from "./openapi-paths-admin";
import { CORE_OPENAPI_PATHS } from "./openapi-paths-core";

export const OPENAPI_PATHS: Record<
  string,
  Partial<Record<HttpMethod, PathSpec>>
> = {
  ...CORE_OPENAPI_PATHS,
  ...ADMIN_OPENAPI_PATHS,
};
