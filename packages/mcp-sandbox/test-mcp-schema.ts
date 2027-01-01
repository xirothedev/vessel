import Ajv from "ajv";
import { DIRECT_TOOLS, CONTRACT_SCHEMAS } from "@vessel/contracts";

const validator = new Ajv({ allErrors: true });
const answer = validator.compile({
  components: { schemas: CONTRACT_SCHEMAS },
  $ref: "#/components/schemas/VesselAnswer",
});
for (const [tool, args, result] of JSON.parse(await Bun.stdin.text())) {
  if (!DIRECT_TOOLS.includes(tool.name)) throw Error("Unknown tool");
  if (!validator.validate(tool.inputSchema, args))
    throw Error(tool.name + ": " + validator.errorsText());
  if (!answer(result))
    throw Error(tool.name + ": " + validator.errorsText(answer.errors));
  if (tool.outputSchema && !validator.validate(tool.outputSchema, result))
    throw Error(tool.name + ": " + validator.errorsText());
  if (
    tool.name === "resolve-composition" &&
    validator.validate(tool.inputSchema, {})
  )
    throw Error("Missing input");
}
