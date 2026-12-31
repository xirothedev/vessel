export const ref = (name: string) => ({
  $ref: `#/components/schemas/${name}`,
});
export const nullable = (schema: Record<string, unknown>) => ({
  anyOf: [schema, { type: "null" }],
});
export const arr = (items: unknown, extra: Record<string, unknown> = {}) => ({
  type: "array",
  items,
  ...extra,
});
export const obj = (
  properties: Record<string, unknown>,
  required: string[] = [],
  extra: Record<string, unknown> = {},
) => ({
  type: "object",
  properties,
  ...(required.length > 0 ? { required } : {}),
  ...extra,
});
export const str = (extra: Record<string, unknown> = {}) => ({
  type: "string",
  ...extra,
});
export const integer = (extra: Record<string, unknown> = {}) => ({
  type: "integer",
  ...extra,
});
export const boolean = (extra: Record<string, unknown> = {}) => ({
  type: "boolean",
  ...extra,
});
export const freeObject = (description?: string) => ({
  type: "object",
  additionalProperties: true,
  ...(description ? { description } : {}),
});
export const stringArray = (extra: Record<string, unknown> = {}) =>
  arr(str(), extra);
