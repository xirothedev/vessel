import type { CredentialToolConfig } from "./policy-types";
import type { TenantSettingsPolicy } from "./policy-types";

export const DIRECT_TOOLS = [
  "resolve-library-id",
  "query-docs",
  "search",
  "get-dependents",
  "resolve-composition",
  "get-upgrade-guide",
  "plan-upgrade",
  "grep-code",
  "glob-code",
  "read-code",
  "find-symbol",
  "diff-code",
] as const;
export type DirectTool = (typeof DIRECT_TOOLS)[number];

export const CODE_MODE_META_TOOLS = ["docs", "search", "execute"] as const;
export const CORE_TOOLS = ["resolve-library-id", "query-docs"] as const;
export const DEFAULT_TOOLS = [
  "search",
  "get-dependents",
  "resolve-composition",
  "get-upgrade-guide",
  "plan-upgrade",
] as const;
export const SOURCE_TOOLS = [
  "grep-code",
  "glob-code",
  "read-code",
  "find-symbol",
  "diff-code",
] as const;

export const VESSEL_METHODS: Record<string, DirectTool> = {
  "vessel.resolveLibraryId": "resolve-library-id",
  "vessel.queryDocs": "query-docs",
  "vessel.search": "search",
  "vessel.getDependents": "get-dependents",
  "vessel.resolveComposition": "resolve-composition",
  "vessel.getUpgradeGuide": "get-upgrade-guide",
  "vessel.planUpgrade": "plan-upgrade",
  "vessel.grepCode": "grep-code",
  "vessel.globCode": "glob-code",
  "vessel.readCode": "read-code",
  "vessel.findSymbol": "find-symbol",
  "vessel.diffCode": "diff-code",
};

export function isCoreTool(name: string): boolean {
  return (CORE_TOOLS as readonly string[]).includes(name);
}
export function isSourceTool(name: string): boolean {
  return (SOURCE_TOOLS as readonly string[]).includes(name);
}
export function isDefaultTool(name: string): boolean {
  return (DEFAULT_TOOLS as readonly string[]).includes(name);
}
export function sourcePackEnabled(
  allowlist: string[],
  experimental: string[],
  allExperimental: boolean,
): boolean {
  if (allExperimental) return true;
  if (
    experimental.includes("source-code") ||
    experimental.includes("code-tools")
  )
    return true;
  return allowlist.some((t) => isSourceTool(t));
}
export function toolAllowed(
  name: string,
  allowlist: string[],
  experimental: string[],
  allExperimental: boolean,
): boolean {
  if (isCoreTool(name)) return true;
  const listed = allowlist.includes(name);
  if (name === "diff-code") {
    return (
      listed ||
      experimental.includes("diff-code") ||
      allExperimental ||
      sourcePackEnabled(allowlist, experimental, false)
    );
  }
  if (isSourceTool(name)) {
    return (
      listed ||
      experimental.includes(name) ||
      allExperimental ||
      experimental.includes("source-code") ||
      experimental.includes("code-tools")
    );
  }
  if (allowlist.length === 0) return isDefaultTool(name);
  return listed;
}

export function toolPolicy(
  config: CredentialToolConfig,
  policy?: Partial<TenantSettingsPolicy> | null,
): CredentialToolConfig {
  const allowedTools = policy?.allowedTools;
  const allowlist = allowedTools
    ? config.allowlist.filter((t) => allowedTools.includes(t))
    : [...config.allowlist];
  const experimentalEnabled = policy?.experimentalEnabled !== false;
  let experimental = experimentalEnabled ? [...config.experimental] : [];
  if (experimentalEnabled && policy?.allowedExperimentalTools) {
    experimental = experimental.filter((t) =>
      policy.allowedExperimentalTools!.includes(t),
    );
  }
  const allExperimental =
    experimentalEnabled &&
    config.allExperimental &&
    !(
      policy?.allowedExperimentalTools &&
      policy.allowedExperimentalTools.length > 0
    );
  return { allowlist, experimental, allExperimental };
}

export function effectiveTools(
  config: CredentialToolConfig,
  policy?: Partial<TenantSettingsPolicy> | null,
): DirectTool[] {
  const normalized = config;
  const cap = policy?.allowedTools;
  return DIRECT_TOOLS.filter((name) => {
    if (
      !toolAllowed(
        name,
        normalized.allowlist,
        normalized.experimental,
        normalized.allExperimental,
      )
    )
      return false;
    if (cap && !isCoreTool(name) && !cap.includes(name)) return false;
    if (isSourceTool(name)) {
      if (policy?.experimentalEnabled === false) return false;
      const allowed = policy?.allowedExperimentalTools;
      if (
        allowed &&
        !allowed.includes(name) &&
        !allowed.includes("source-code") &&
        !allowed.includes("code-tools")
      )
        return false;
    }
    return true;
  });
}
