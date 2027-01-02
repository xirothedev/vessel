"""Validate real API query parameters, requests and success/error responses."""

import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from jsonschema import Draft202012Validator

SPEC = json.loads(
    (Path(__file__).parents[1] / "packages/contracts/openapi.json").read_text()
)


validated = {"parameters": 0, "errors": 0, "requests": 0, "responses": 0}


def validate(path, verb, body, payload, status):
    if 300 <= status < 400:
        return
    route = path.split("?")[0]
    route = next(
        (
            key
            for key in SPEC["paths"]
            if re.fullmatch(re.sub(r"\{[^}]+\}", "[^/]+", key), route)
        ),
        None,
    )
    if route is None and status == 404:
        schema = SPEC["components"]["schemas"]["ErrorResponse"]
        assert Draft202012Validator(
            {"components": SPEC["components"], **schema}
        ).is_valid(payload)
        validated["errors"] += 1
        return
    assert route, "undocumented route"
    methods = SPEC["paths"][route]
    op = next(iter(methods.values())) if status == 405 else methods[verb.lower()]
    response = op["responses"][str(status)]
    if status < 300:
        params = {p["name"]: p for p in op.get("parameters", []) if p["in"] == "query"}
        values = parse_qs(urlsplit(path).query, keep_blank_values=True)
        for name, p in params.items():
            if p.get("required"):
                assert name in values, f"{route}: missing {name}"
        for name, raw in values.items():
            assert name in params and len(raw) == 1, (
                f"{route}: invalid query parameter {name}"
            )
            schema = params[name]["schema"]
            value = int(raw[0]) if schema.get("type") == "integer" else raw[0]
            assert Draft202012Validator(
                {"components": SPEC["components"], **schema}
            ).is_valid(value), f"{route}: invalid {name}"
            validated["parameters"] += 1
    if status >= 400:
        validated["errors"] += 1
    for part, data in [
        (op.get("requestBody") if status < 300 else None, body),
        (response, payload),
    ]:
        if not part or "content" not in part:
            continue
        validated["responses" if part is response else "requests"] += 1
        schema = next(iter(part["content"].values()))["schema"]
        validator = Draft202012Validator({"components": SPEC["components"], **schema})
        issue = next(validator.iter_errors(data), None)
        if issue:
            raise AssertionError(f"{verb} {route} {issue.json_path}: {issue.validator}")
