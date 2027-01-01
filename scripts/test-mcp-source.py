"""Transport assertions called by test-mcp-corrections.py."""


def exercise(call, verify, mode, catalog):
    react, nextjs, repo = "/facebook/react", "/vercel/next.js", "/vercel/swr"
    tail, _ = call("read-code", repo="fixture/tails", file_path="src/tail.ts#L101-L101")
    verify(
        "read-code preserves source beyond documentation excerpt",
        [e["line"] for e in tail.get("code", {}).get("entries", [])] == [101]
        and "sourceTail()" in tail["code"]["entries"][0]["text"],
    )
    grep, _ = call("grep-code", repo="fixture/tails", pattern="sourceTail")
    verify(
        "grep-code searches full source body",
        [e["line"] for e in grep.get("code", {}).get("entries", [])] == [101],
    )
    patch, _ = call("diff-code", repo="fixture/tails", base="1.0.0", view="patch")
    verify(
        "diff-code compares source tails rather than excerpts",
        [e["line"] for e in patch.get("code", {}).get("entries", [])] == [101, 101]
        and {c["version"] for c in patch["citations"]} == {"1.0.0", "2.0.0"},
    )
    for anchor in ("src/a.ts#L2-L3", "src/a.ts:2-3", "src/a.ts#L2C1-L3C2"):
        first, text = call("read-code", repo=repo, file_path=anchor, limit=1)
        offset = int(first.get("paging", {}).get("nextCursor") or 0)
        verify(
            "bounded first page offers offset 3",
            offset == 3 and first["code"]["entries"][0]["line"] == 2,
        )
        second, _ = call(
            "read-code", repo=repo, file_path=anchor, limit=1, offset=offset
        )
        verify(
            "advertised offset retains upper bound",
            [e["line"] for e in second.get("code", {}).get("entries", [])] == [3]
            and second.get("paging", {}).get("nextCursor") is None
            and not second.get("paging", {}).get("truncated", True),
        )
        verify(
            "continuation citations are contiguous and distinct",
            bool(second.get("citations"))
            and second["citations"][0]["startLine"] == 3
            and second["citations"][0]["id"] != first["citations"][0]["id"],
        )
        if mode == "direct":
            verify(
                "readable continuation guidance", "same request with offset 3" in text
            )
    for offset in (0, 1, 4):
        invalid, _ = call(
            "read-code", repo=repo, file_path="src/a.ts#L2-L3", offset=offset
        )
        verify(
            "out-of-anchor offset rejected",
            invalid.get("error", {}).get("code") == "invalid_arguments"
            and invalid["credits"]["used"] == 0,
        )
    for view in ("patch", "api", "name-status", "stat"):
        diff, _ = call("diff-code", repo=repo, base="2.0.0", view=view)
        verify(
            "base exact and target latest",
            diff.get("code", {}).get("baseVersionMatch") == "exact"
            and diff.get("versionMatch") == "latest",
        )
        verify(
            "per-side citation match mode",
            (bool(diff.get("citations")) or not diff["code"]["entries"])
            and all(
                c["versionMatch"] == ("exact" if c["version"] == "2.0.0" else "latest")
                for c in diff["citations"]
            ),
        )
        if view == "patch":
            verify(
                "removed and added lines cite their snapshots",
                {c["version"] for c in diff["citations"]} == {"2.0.0", "2.1.0"},
            )
    deleted, _ = call(
        "diff-code", repo="fixture/lines", base="1.0.0", view="name-status"
    )
    verify(
        "deleted file cites explicit base",
        any(
            c["path"] == "src/removed.ts" and c["versionMatch"] == "exact"
            for c in deleted["citations"]
        ),
    )
    definitions, _ = call(
        "find-symbol", repo="fixture/lines", operation="definition", symbol="read"
    )
    candidates = definitions.get("code", {}).get("entries", [])
    verify(
        "definition ambiguity has selectable targets",
        len(candidates) == 2 and all(e.get("target") for e in candidates),
    )
    if candidates and candidates[0].get("target"):
        chosen, _ = call(
            "find-symbol",
            repo="fixture/lines",
            operation="definition",
            symbol="read",
            target=candidates[0]["target"],
        )
        verify("selected definition is unique", len(chosen["code"]["entries"]) == 1)
    filtered, _ = call(
        "find-symbol",
        repo="fixture/lines",
        operation="definition",
        symbol="read",
        scope="src",
    )
    verify(
        "definition scope filter",
        len(filtered["code"]["entries"]) == 1
        and filtered["code"]["entries"][0]["path"] == "src/lines.ts",
    )
    multiline, _ = call(
        "grep-code",
        repo="fixture/lines",
        path="src",
        pattern="read\\(\\) \\{\\n  return",
        multiline=True,
    )
    verify(
        "multiline grep maps spans onto cited lines",
        [e["line"] for e in multiline["code"]["entries"]] == [2, 3]
        and [c["startLine"] for c in multiline["citations"]] == [2, 3],
    )
    fragments, _ = call(
        "grep-code",
        repo="fixture/lines",
        path="src",
        pattern="read\\(\\) \\{\\n  return",
        multiline=True,
        **{"-o": True},
    )
    verify(
        "multiline matching fragments",
        [e["text"] for e in fragments["code"]["entries"]] == ["read() {", "  return"],
    )
    filtered, _ = call(
        "grep-code",
        repo="fixture/lines",
        pattern="read",
        glob="!tests/**",
        type="ts",
        output_mode="files_with_matches",
    )
    verify(
        "source filters exclude tests before paging",
        [e["path"] for e in filtered["code"]["entries"]] == ["src/lines.ts"],
    )
    for lib, version, status in (
        (repo, "1.0.0", "preparing"),
        (repo, "9", "version_not_found"),
        (react, "18.3.1", "source_not_indexed"),
    ):
        answer, _ = call("glob-code", repo=lib, version=version)
        verify(
            "normal " + status,
            answer["status"] == status
            and answer["credits"]["used"] == 0
            and bool(answer["nextSteps"]),
        )
    bad, _ = call("resolve-library-id", libraryName="react//bad", query="cleanup")
    verify(
        "malformed ID is typed",
        bad.get("error", {}).get("code") == "invalid_library_id",
    )
    guide, _ = call(
        "get-upgrade-guide", libraryId=nextjs, fromVersion="14.0.0", toVersion="15.0.0"
    )
    verify(
        "guide exact version metadata",
        guide.get("servedVersion") == "15.0.0"
        and guide.get("requestedVersion") == "15.0.0"
        and guide.get("versionMatch") == "exact",
    )
    preview, _ = call("plan-upgrade", libraryId=nextjs, fromVersion="14.0.0")
    verify(
        "preview is untrusted read-only evidence",
        any(w["code"] == "untrusted_content" for w in preview["warnings"])
        and preview["upgrades"]["preview"]["applyAvailable"] is False,
    )
