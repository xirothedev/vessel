import { SESSION_COOKIE_NAME } from "./constants";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";
export type AuthMode =
  "none" | "session" | "bearer" | "session_or_bearer" | "admin";
export type RequestContentType =
  "application/json" | "application/x-www-form-urlencoded";

export interface PathSpec {
  method: HttpMethod;
  auth: AuthMode;
  request?: string;
  response?: string;
  query?: string;
  requestContentType?: RequestContentType;
  responseContentType?: string;
  status?: number;
  requestRequired?: boolean;
  noRequestBody?: boolean;
}

export const AUTH_SECURITY: Record<
  AuthMode,
  Array<Record<string, string[]>>
> = {
  none: [],
  session: [{ sessionCookie: [] }],
  bearer: [{ bearerAuth: [] }],
  session_or_bearer: [{ sessionCookie: [] }, { bearerAuth: [] }],
  admin: [{ bearerAuth: [] }, { sessionCookie: [] }],
};

export const OPENAPI_SECURITY_SCHEMES = {
  sessionCookie: {
    type: "apiKey",
    in: "cookie",
    name: SESSION_COOKIE_NAME,
  },
  bearerAuth: { type: "http", scheme: "bearer" },
} as const;

export const OPENAPI_ERROR_STATUSES = [
  400, 401, 403, 404, 405, 409, 413, 415, 429, 500, 503,
] as const;

export const OPENAPI_INFO = {
  title: "Vessel API",
  version: "1.0.0",
  description:
    "Agent-first Vessel API. Plan-only: no apply endpoints. MCP is read-only.",
} as const;
