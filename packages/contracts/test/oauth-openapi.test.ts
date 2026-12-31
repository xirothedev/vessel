import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
const readSpec = () =>
  JSON.parse(readFileSync(new URL("../openapi.json", import.meta.url), "utf8"));
function resolveRef(spec: ReturnType<typeof readSpec>, ref: string) {
  expect(ref).toStartWith("#/components/schemas/");
  return spec.components.schemas[ref.slice("#/components/schemas/".length)];
}
describe("OAuth schemas", () => {
  test("token and revocation requests are concrete form-urlencoded schemas", () => {
    const spec = readSpec();
    const tokenBody = spec.paths["/oauth/token"].post.requestBody;
    expect(Object.keys(tokenBody.content)).toEqual([
      "application/x-www-form-urlencoded",
    ]);
    const tokenRef =
      tokenBody.content["application/x-www-form-urlencoded"].schema.$ref;
    expect(tokenRef).toBe("#/components/schemas/OAuthTokenRequest");
    const tokenSchema = resolveRef(spec, tokenRef);
    expect(tokenSchema.type).toBe("object");
    expect(tokenSchema.required).toContain("grant_type");
    expect(tokenSchema.required).toContain("client_id");
    for (const field of [
      "grant_type",
      "client_id",
      "code",
      "redirect_uri",
      "code_verifier",
      "refresh_token",
      "resource",
      "scope",
    ]) {
      expect(tokenSchema.properties[field]).toBeTruthy();
    }
    expect(tokenSchema.properties.code_verifier.type).toBe("string");
    expect(
      tokenSchema.oneOf.some(
        (branch: { required?: string[] }) =>
          branch.required?.includes("code_verifier") &&
          branch.required?.includes("code") &&
          branch.required?.includes("redirect_uri"),
      ),
    ).toBe(true);

    const revokeBody = spec.paths["/oauth/revoke"].post.requestBody;
    expect(Object.keys(revokeBody.content)).toEqual([
      "application/x-www-form-urlencoded",
    ]);
    const revokeRef =
      revokeBody.content["application/x-www-form-urlencoded"].schema.$ref;
    expect(revokeRef).toBe("#/components/schemas/OAuthRevocationRequest");
    const revokeSchema = resolveRef(spec, revokeRef);
    expect(revokeSchema.required).toContain("token");
    expect(revokeSchema.required).toContain("client_id");
    expect(revokeSchema.properties.token.type).toBe("string");
    expect(revokeSchema.properties.token_type_hint.enum).toEqual([
      "access_token",
      "refresh_token",
    ]);
  });

  test("authorize GET query params, POST form params, DCR JSON, and consent shapes", () => {
    const spec = readSpec();
    const authorizeGet = spec.paths["/oauth/authorize"].get;
    const getParams = Object.fromEntries(
      authorizeGet.parameters.map(
        (p: { name: string; in: string; required: boolean }) => [p.name, p],
      ),
    );
    for (const name of [
      "response_type",
      "client_id",
      "redirect_uri",
      "code_challenge",
      "code_challenge_method",
      "scope",
      "state",
      "resource",
    ]) {
      expect(getParams[name]?.in).toBe("query");
    }
    expect(getParams.client_id.required).toBe(true);
    expect(authorizeGet.requestBody).toBeUndefined();
    const authorizePostBody = spec.paths["/oauth/authorize"].post.requestBody;
    expect(
      authorizePostBody.content["application/x-www-form-urlencoded"].schema
        .$ref,
    ).toBe("#/components/schemas/OAuthAuthorizeRequest");

    const dcr = spec.paths["/oauth/register"].post;
    expect(dcr.requestBody.content["application/json"].schema.$ref).toBe(
      "#/components/schemas/OAuthClientRegistrationRequest",
    );
    expect(dcr.responses["201"].content["application/json"].schema.$ref).toBe(
      "#/components/schemas/OAuthClientRegistrationResponse",
    );
    const dcrSchema = resolveRef(
      spec,
      dcr.requestBody.content["application/json"].schema.$ref,
    );
    expect(dcrSchema.required).toContain("redirect_uris");
    expect(dcrSchema.properties.token_endpoint_auth_method.const).toBe("none");

    const consentGet = spec.paths["/api/oauth/consent"].get;
    expect(consentGet.parameters[0]).toMatchObject({
      name: "request_id",
      in: "query",
      required: true,
    });
    const consentPost = spec.paths["/api/oauth/consent"].post;
    expect(
      consentPost.requestBody.content["application/json"].schema.$ref,
    ).toBe("#/components/schemas/ConsentDecisionRequest");
    expect(
      consentGet.responses["200"].content["application/json"].schema.$ref,
    ).toBe("#/components/schemas/ConsentInspectResponse");
  });
});
