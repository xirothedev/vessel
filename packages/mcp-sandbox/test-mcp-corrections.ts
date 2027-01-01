import Ajv from "ajv";
import { CONTRACT_SCHEMAS } from "@vessel/contracts";

// Validate live direct and guest answers, including actionable outcomes and errors.
const validator = new Ajv({ allErrors: true });
const answer = validator.compile({
  components: { schemas: CONTRACT_SCHEMAS },
  $ref: "#/components/schemas/VesselAnswer",
});
const records = JSON.parse(await Bun.stdin.text());
const nativeSchema = records.find(
  ([tool]: [{ name: string }]) => tool.name === "search",
)[0].outputSchema;
for (const [tool, args, result] of records) {
  if (result.status !== "error" && !validator.validate(tool.inputSchema, args))
    throw Error(tool.name + " input: " + validator.errorsText());
  if (!validator.validate(tool.outputSchema ?? nativeSchema, result))
    throw Error(tool.name + " advertised output: " + validator.errorsText());
}
console.log(`${records.length} live MCP outputs passed advertised schemas`);
const mismatches = new Set<string>();
let failed = 0;
for (const [tool, , result] of records) {
  if (answer(result)) continue;
  failed++;
  mismatches.add(tool.name + ": " + validator.errorsText(answer.errors));
}
for (const mismatch of mismatches) console.error(mismatch);
console.log(
  `Shared VesselAnswer parity: ${records.length - failed} passed, ${failed} failed`,
);
if (failed) process.exitCode = 1;
