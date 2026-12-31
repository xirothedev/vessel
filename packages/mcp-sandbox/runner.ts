import { parse } from "acorn";
import { VESSEL_METHODS } from "@vessel/contracts";
import { readSync, writeSync } from "node:fs";
import { getQuickJS } from "quickjs-emscripten";
import { MCP_CODE_MODE_LIMITS as limits } from "@vessel/contracts";

// Parse only. Guest source is evaluated exclusively by QuickJS, once.
function arrow(source: string) {
  try {
    const { body } = parse(source, { ecmaVersion: "latest" });
    const stmt = body[0];
    if (body.length !== 1 || stmt?.type !== "ExpressionStatement") return;
    const expr = stmt.expression;
    if (
      expr.type === "ArrowFunctionExpression" &&
      expr.async &&
      !expr.params.length
    )
      return source.slice(expr.start, expr.end);
  } catch {
    return;
  }
}
function receive(max: number) {
  const data = Buffer.alloc(max + 1);
  let size = 0;
  while (size <= max) {
    const n = readSync(0, data, size, data.length - size, null);
    if (!n) throw Error("closed");
    size += n;
    if (data[size - 1] === 10) return data.toString("utf8", 0, size - 1);
  }
  throw Error("oversized");
}
function send(line: string) {
  const data = Buffer.from(`${line}\n`);
  for (let i = 0; i < data.length;) i += writeSync(1, data, i);
}
async function execute() {
  const start = performance.now();
  const cpu = process.cpuUsage();
  const { methods, code }: { methods: string[]; code: string } = JSON.parse(
    receive(4194304),
  );
  const program = arrow(code);
  if (!program) return "invalid_arguments";
  const qjs = await getQuickJS();
  const runtime = qjs.newRuntime();
  runtime.setMemoryLimit(limits.memoryMb * 1024 * 1024);
  runtime.setMaxStackSize(512 * 1024);
  let failure = "";
  let calls = 0;
  let bytes = 0;
  const logs: string[] = [];
  runtime.setInterruptHandler(() => {
    const { user, system } = process.cpuUsage(cpu);
    if (
      user + system >= limits.cpuMs * 1000 ||
      performance.now() - start >= limits.wallMs
    )
      failure = "sandbox_limit";
    return !!failure;
  });
  const vm = runtime.newContext();
  const bridge = vm.newFunction("read", (key, value) => {
    const method = vm.getString(key);
    const args = vm.getString(value);
    if (!methods.includes(method)) failure = "tool_disabled";
    if (++calls > limits.maxCalls) failure = "call_limit";
    const frame = JSON.stringify({ method, args: JSON.parse(args) });
    if (Buffer.byteLength(frame) > limits.outputBytes) failure = "output_limit";
    if (failure) throw Error(failure);
    send(frame);
    return vm.newString(receive(limits.outputBytes));
  });
  const log = vm.newFunction("log", (value) => {
    const text = vm.getString(value);
    bytes += Buffer.byteLength(text) + 3;
    if (bytes > limits.outputBytes) {
      failure = "output_limit";
      throw Error(failure);
    }
    logs.push(text);
  });
  vm.setProp(vm.global, "bridge", bridge);
  vm.setProp(vm.global, "emit", log);
  // Capture and delete private callbacks before compiling guest code. No module loader.
  const setup = vm.evalCode(
    `((read, log) => {
    delete globalThis.bridge; delete globalThis.emit;
    const {parse, stringify} = JSON;
    const methods = Object.create(null);
    for (const name of ${JSON.stringify(methods)}) {
      methods[name] = args => parse(read(name, stringify(args ?? {})));
    }
    Object.defineProperty(globalThis, 'vessel', {value: new Proxy(Object.freeze(methods), {
      get(target, name) {
        if (typeof name === 'string' && !(name in target) && ${JSON.stringify(Object.keys(VESSEL_METHODS).map((k) => k.slice(7)))}.includes(name))
          return () => read(name, '{}');
        return target[name];
      }
    })});
    Object.defineProperty(globalThis, 'console', {value: Object.freeze({log: (...xs) => log(xs.map(String).join(' '))})});
    for (const fn of [Function, (async()=>{}).constructor, (function*(){}).constructor, (async function*(){}).constructor]) {
      Object.defineProperty(fn.prototype, 'constructor', {value: undefined, configurable: false, writable: false});
    }
    delete globalThis.eval; delete globalThis.Function;
  })(bridge, emit)`,
    "setup",
    { type: "global" },
  );
  if (setup.error) throw Error("setup");
  const promise = vm.evalCode(
    `"use strict"; (\n${program}\n)().then(value => JSON.stringify(value ?? null))`,
    "execute",
    { type: "global" },
  );
  if (promise.error) return failure || "sandbox_error";
  const jobs = runtime.executePendingJobs();
  if (jobs.error || failure) return failure || "sandbox_error";
  const result = vm.getPromiseState(promise.value);
  if (result.type !== "fulfilled" || vm.typeof(result.value) !== "string")
    return "sandbox_error";
  const text = vm.getString(result.value);
  if (Buffer.byteLength(text) > limits.outputBytes) return "output_limit";
  const line = JSON.stringify({ status: "ok", result: JSON.parse(text), logs });
  if (Buffer.byteLength(line) > limits.outputBytes) return "output_limit";
  send(line);
  return "";
}
// Single-use process: the OS releases the WASM heap on every exit.
const error = await execute().catch(() => "sandbox_error");
if (error) send(JSON.stringify({ status: "error", code: error }));
