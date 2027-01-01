"""OpenAPI 3.x paths only. Reference resolution never performs I/O."""

import json
import re

from transport import Failure, check_source, clean, require


def parse(text):
    if text.lstrip().startswith("{"):
        return json.loads(text)
    try:
        import yaml
    except ImportError:
        raise Failure("install_pyyaml") from None
    try:
        for event in yaml.parse(text, Loader=yaml.SafeLoader):
            require(not isinstance(event, yaml.AliasEvent), "yaml_alias_unsupported")
        return yaml.safe_load(text)
    except yaml.YAMLError as error:
        raise Failure("invalid_yaml") from error


def parameters(values):
    require(isinstance(values, list))
    out = {}
    for value in values:
        if "$ref" in value:
            key = clean(value["$ref"])
            out[key] = key
        else:
            key = clean(value["in"]) + ":" + clean(value["name"])
            out[key] = key + (" required" if value.get("required") else "")
    return out


def normalize_keys(value):
    # YAML permits bare integer status keys. Normalize before sorting and
    # reject collisions instead of overwriting a quoted status.
    if isinstance(value, list):
        return [normalize_keys(entry) for entry in value]
    if not isinstance(value, dict):
        return value
    result = {}
    for key, entry in value.items():
        require(type(key) in (int, str) and str(key) not in result)
        result[str(key)] = normalize_keys(entry)
    return result


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def openapi(ctx):
    url = check_source(ctx)
    spec = normalize_keys(parse(ctx.fetch(url, limit=2097152).decode("utf-8-sig")))
    require(re.fullmatch(r"3\.\d+\.\d+", spec["openapi"]), "unsupported_openapi")
    version = spec["info"]["version"]
    require(version == ctx.job["version"], "version_mismatch")
    ctx.out.update(
        version=version,
        version_source="openapi.info.version",
        spec=canonical(spec),
    )
    for path, item in sorted(spec["paths"].items()):
        if path.startswith("x-"):
            continue
        require(
            path.startswith("/")
            and path == clean(path)
            and not any(c.isspace() for c in path)
        )
        if "$ref" in item:
            ctx.out["warning"] = "partial_failure"
        common = parameters(item.get("parameters", []))
        for method in (
            "delete",
            "get",
            "head",
            "options",
            "patch",
            "post",
            "put",
            "trace",
        ):
            if method not in item:
                continue
            if len(ctx.out["items"]) >= ctx.job["pages"]:
                ctx.out["warning"] = "operation_limit"
                return
            op = item[method]
            require(isinstance(op, dict) and isinstance(op.get("responses"), dict))
            details = canonical(op)
            require(len(details) <= 262144, "operation_limit")
            args = common | parameters(op.get("parameters", []))
            title = f"{method.upper()} {path}"
            pointer = path.replace("~", "~0").replace("/", "~1")
            ctx.item(
                path,
                title,
                "",
                f"{url}#/paths/{pointer}/{method}",
                method=method.upper(),
                operation_id=clean(op.get("operationId", "")),
                summary=clean(op.get("summary", "")),
                description=clean(op.get("description", "")),
                parameters=sorted(args.values()),
                details=details,
            )
            ctx.out["attempts"] += 1
