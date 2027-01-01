"""Read-only npm releases and GitHub REST objects. Never materialize a checkout."""

import base64
import gzip
import hashlib
import io
import json
import re
import tarfile
from datetime import datetime
from urllib.parse import quote

from transport import Failure, clean, origin, require, safe_path

NAME = r"(?:@[a-z0-9_.-]+/)?[a-z0-9_~-][a-z0-9_.~-]*"


def timestamp(ctx, value, source):
    if not value:
        return
    require(re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z", value))
    datetime.fromisoformat(value)
    ctx.out.update(date=value, date_source=source)


def registry(ctx):
    name = ctx.job["locator"].removeprefix("npm/").removeprefix("npm:")
    version = ctx.job["version"]
    require(re.fullmatch(NAME, name) and safe_path(name), "invalid_package")
    require(
        re.fullmatch(r"\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?", version),
        "exact_version_required",
    )
    base = ctx.cfg["registry"]
    require(origin(base) == base, "invalid_registry")
    url = base + "/" + quote(name, safe="@")
    if ctx.state:
        archive(ctx, name, version)
        return
    pack = ctx.api(url)
    require(pack["name"] == name and version in pack["versions"], "release_missing")
    release = pack["versions"][version]
    require(
        release["name"] == name and release["version"] == version, "release_mismatch"
    )
    timestamp(ctx, pack.get("time", {}).get(version), "npm.time")
    ctx.out.update(version=version, version_source="npm.versions")
    for field, kind in [
        ("dependencies", "dependency"),
        ("devDependencies", "dev"),
        ("optionalDependencies", "optional"),
        ("peerDependencies", "peer"),
        ("engines", "runtime"),
    ]:
        for target, spec in sorted(release.get(field, {}).items()):
            if field == "dependencies" and target in release.get(
                "optionalDependencies", {}
            ):
                continue
            require(
                re.fullmatch(NAME, target)
                and isinstance(spec, str)
                and clean(spec) == spec
                and "\n" not in spec
                and "\t" not in spec
                and 0 < len(spec) <= 1024
                and len(ctx.out["relations"]) < 2048,
                "invalid_relation",
            )
            resolved = target
            if kind != "runtime" and spec.startswith("npm:"):
                alias = re.fullmatch(rf"npm:({NAME})(?:@[^@\s].*)?", spec)
                if not alias:
                    raise Failure("invalid_relation")
                resolved = alias[1]
            ctx.out["relations"].append(
                {
                    "declared": target,
                    "target": resolved,
                    "kind": kind,
                    "specifier": spec,
                    "evidence": f"{url}#/versions/{version}/{field}",
                }
            )
    dist = release["dist"]
    tar = dist["tarball"]
    require(
        origin(tar) == base
        and safe_path(tar[len(base) + 1 :])
        and tar.endswith(".tgz"),
        "archive_denied",
    )
    ctx.more(tar=tar, integrity=dist["integrity"])


def member_bytes(tar: tarfile.TarFile, member: tarfile.TarInfo) -> bytes:
    stream = tar.extractfile(member)
    if stream is None:
        raise ValueError("missing member")
    with stream:
        return stream.read()


def archive(ctx, name, version):
    url = ctx.state["tar"]
    data = ctx.fetch(url)
    digest = base64.b64encode(hashlib.sha512(data).digest()).decode()
    require("sha512-" + digest == ctx.state["integrity"], "archive_integrity")
    with gzip.GzipFile(fileobj=io.BytesIO(data)) as stream:
        expanded = stream.read(min(ctx.remaining(), 16777216) + 1)
    require(len(expanded) <= 16777216, "byte_limit")
    ctx.charge(len(expanded))
    docs = {}
    manifest = None
    with tarfile.open(fileobj=io.BytesIO(expanded), mode="r:") as tar:
        for index, member in enumerate(tar):
            require(index < 10000, "archive_limit")
            if (
                not member.isfile()
                or member.sparse is not None
                or not member.name.startswith("package/")
            ):
                continue
            path = member.name.removeprefix("package/")
            if path == "package.json":
                require(manifest is None and member.size <= 1048576)
                manifest = json.loads(member_bytes(tar, member))
            elif safe_path(path) and re.fullmatch(
                r"(?i)(?:readme|changelog|history)(?:\.md|\.txt)?|docs/.+\.mdx?", path
            ):
                require(path not in docs and member.size <= 1048576, "archive_limit")
                docs[path] = member_bytes(tar, member).decode()
    require(
        manifest and manifest["name"] == name and manifest["version"] == version,
        "release_mismatch",
    )
    for path in sorted(docs, key=lambda p: (not p.lower().startswith("readme"), p)):
        if not docs[path].strip():
            continue
        if len(ctx.out["items"]) >= ctx.job["pages"]:
            ctx.out["warning"] = "page_limit"
            break
        ctx.item(path, path, docs[path], url + "#package/" + path)
        ctx.out["attempts"] += 1


def sha(value):
    require(re.fullmatch("[a-f0-9]{40}", value), "invalid_git_object")
    return value


def git(ctx):
    locator, _, fragment = ctx.job["locator"].partition("#")
    repo = locator.removeprefix("https://github.com/").removesuffix(".git")
    ref = ctx.job["version"]
    require(
        repo.count("/") == 1
        and safe_path(repo)
        and safe_path(ref)
        and (not fragment or fragment == ref),
        "invalid_repository",
    )
    base = ctx.cfg["github"]
    require(origin(base) == base, "invalid_provider")
    api = f"{base}/repos/{repo}"
    state = ctx.state
    if not state:
        result = ctx.api(api + "/commits/" + quote(ref, safe=""))
        commit = sha(result["sha"])
        if re.fullmatch("[a-f0-9]{40}", ref):
            require(commit == ref, "commit_mismatch")
        timestamp(ctx, result["commit"]["committer"].get("date"), "git.commit")
        ctx.out.update(commit=commit, version=ref, version_source="github.commits")
        ctx.more(commit=commit, tree=sha(result["commit"]["tree"]["sha"]))
    elif "files" not in state:
        tree = ctx.api(api + "/git/trees/" + state["tree"] + "?recursive=1")
        require(tree["sha"] == state["tree"], "tree_mismatch")
        files = []
        for entry in tree["tree"]:
            if entry["type"] != "blob" or entry["mode"] not in ("100644", "100755"):
                continue
            path = entry["path"]
            if not safe_path(path) or ".git" in path.split("/"):
                ctx.out["warning"] = "partial_failure"
                continue
            size = entry["size"]
            require(type(size) is int and 0 <= size < 2**63)
            files.append((path, sha(entry["sha"]), size, entry["mode"]))
        files.sort(
            key=lambda row: (not row[0].lower().endswith((".md", ".mdx")), row[0])
        )
        require(len({row[0] for row in files}) == len(files))
        if tree["truncated"] or len(files) > ctx.job["pages"]:
            ctx.out["warning"] = "tree_limit"
        if files:
            ctx.more(files=files[: ctx.job["pages"]])
    else:
        path, blob, size, mode = state["files"].pop(0)
        content = ""
        binary = has_nul = False
        if size <= 1048576:
            result = ctx.api(api + "/git/blobs/" + blob)
            require(
                result["sha"] == blob and result["encoding"] == "base64",
                "blob_mismatch",
            )
            raw = base64.b64decode(result["content"].replace("\n", ""), validate=True)
            require(
                len(raw) == size
                and hashlib.sha1(f"blob {size}\0".encode() + raw).hexdigest() == blob,
                "blob_mismatch",
            )
            has_nul = b"\0" in raw
            try:
                content = raw.decode()
                binary = has_nul
            except UnicodeDecodeError:
                binary = True
        ctx.item(
            path,
            path,
            content,
            f"https://github.com/{repo}/blob/{state['commit']}/{path}",
            size=size,
            binary=binary,
            has_nul=has_nul,
            blob=blob,
            mode=mode,
        )
        ctx.out["attempts"] = 1
        if state["files"]:
            ctx.more()
