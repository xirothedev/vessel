import type { HttpMethod, PathSpec } from "./openapi-types";

export const ADMIN_OPENAPI_PATHS: Record<
  string,
  Partial<Record<HttpMethod, PathSpec>>
> = {
  "/api/admin/sources": {
    get: {
      method: "get",
      auth: "admin",
      query: "SourceListQuery",
      response: "SourceList",
    },
    post: {
      method: "post",
      auth: "admin",
      request: "SourceCreate",
      response: "Source",
      status: 201,
    },
  },
  "/api/admin/sources/{id}": {
    get: { method: "get", auth: "admin", response: "Source" },
    put: {
      method: "put",
      auth: "admin",
      request: "SourceUpdate",
      response: "Source",
    },
  },
  "/api/admin/sources/{id}/test": {
    post: { method: "post", auth: "admin", response: "SourceTest" },
  },
  "/api/admin/sources/{id}/enable": {
    post: { method: "post", auth: "admin", response: "Source" },
  },
  "/api/admin/sources/{id}/disable": {
    post: { method: "post", auth: "admin", response: "Source" },
  },
  "/api/admin/jobs": {
    get: {
      method: "get",
      auth: "admin",
      query: "JobListQuery",
      response: "JobList",
    },
  },
  "/api/admin/jobs/pause": {
    post: {
      method: "post",
      auth: "admin",
      request: "ControlReason",
      response: "QueueControl",
    },
  },
  "/api/admin/jobs/resume": {
    post: {
      method: "post",
      auth: "admin",
      request: "ControlReason",
      response: "QueueControl",
    },
  },
  "/api/admin/jobs/drain": {
    post: {
      method: "post",
      auth: "admin",
      request: "ControlReason",
      response: "QueueControl",
    },
  },
  "/api/admin/jobs/cancel": {
    post: {
      method: "post",
      auth: "admin",
      request: "BulkCancel",
      response: "BulkCancelResult",
    },
  },
  "/api/admin/jobs/retry": {
    post: {
      method: "post",
      auth: "admin",
      request: "JobRetry",
      response: "Job",
    },
  },
  "/api/admin/diagnostics": {
    get: { method: "get", auth: "admin", response: "Diagnostics" },
  },
  "/api/admin/audit": {
    get: {
      method: "get",
      auth: "admin",
      query: "AuditQuery",
      response: "AuditList",
    },
  },
  "/api/admin/settings": {
    get: { method: "get", auth: "admin", response: "Settings" },
    put: {
      method: "put",
      auth: "admin",
      request: "SettingsUpdate",
      response: "Settings",
    },
  },
};
