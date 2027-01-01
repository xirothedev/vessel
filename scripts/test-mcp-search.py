"""Transport assertions called by test-mcp-corrections.py."""


def exercise(call, verify, mode, catalog):
    react, nextjs = "/facebook/react", "/vercel/next.js"
    for ids in ([react, nextjs], [nextjs, react]):
        answer, text = call("search", query="cleanup", libraries=ids)
        verify(
            "ranked library metadata",
            answer.get("libraryId") == react
            and answer.get("servedVersion") == "18.3.1"
            and answer.get("availableVersions") == ["18.3.1"],
        )
        snippets = answer.get("docs", {}).get("snippets", [])
        verify(
            "qualified citations",
            bool(snippets)
            and all(
                any(
                    c["id"] == s["citation"]
                    and c["libraryId"] == react
                    and c["version"] == "18.3.1"
                    for c in answer["citations"]
                )
                for s in snippets
            ),
        )
        if mode == "direct":
            verify(
                "markdown qualifies source", "Library: " + react + " @ 18.3.1" in text
            )
        next_answer, _ = call("search", query="routes", libraries=ids)
        verify(
            "metadata follows Next when it ranks first",
            next_answer.get("libraryId") == nextjs
            and "14.0.0" in next_answer.get("availableVersions", [])
            and "18.3.1" not in next_answer.get("availableVersions", [])
            and all(c["libraryId"] == nextjs for c in next_answer["citations"]),
        )
    for ids in ([react + "@17", nextjs + "@16"], [nextjs + "@16", react + "@17"]):
        answer, _ = call("search", query="cleanup", libraries=ids, version="latest")
        conflicts = [
            w["message"]
            for w in answer.get("warnings", [])
            if w["code"] == "version_conflict"
        ]
        verify(
            "all suffix conflicts survive ranking",
            len(conflicts) == 2
            and all(
                any(lib in message for message in conflicts) for lib in (react, nextjs)
            ),
        )
        verify(
            "ranked suffix and explicit metadata",
            answer.get("suffixVersion") == "17"
            and answer.get("requestedVersion") == "latest"
            and answer.get("availableVersions") == ["18.3.1"],
        )
    empty, _ = call("search", query="orchidchronicle", libraries=[react, nextjs])
    verify(
        "empty multi search does not select final input",
        empty.get("libraryId") is None
        and empty.get("servedVersion") is None
        and empty.get("availableVersions") == []
        and not empty.get("docs", {}).get("snippets"),
    )
    ambiguous, _ = call("search", query="cleanup", libraries=["reac", nextjs])
    verify(
        "ambiguous input is actionable",
        ambiguous["status"] == "ambiguous_library"
        and bool(ambiguous.get("candidates"))
        and ambiguous["credits"]["used"] == 0,
    )
    missing, _ = call(
        "search", query="cleanup", libraries=[react + "@17", nextjs], version="99"
    )
    verify(
        "missing explicit version retains suffix conflict",
        missing["status"] == "version_not_found"
        and missing.get("availableVersions") == ["18.3.1"]
        and any(w["code"] == "version_conflict" for w in missing["warnings"]),
    )
    for ids in ([react + "@17", nextjs], [nextjs, react + "@17"]):
        conflict, _ = call("search", query="cleanup", libraries=ids, version="14.0.0")
        verify(
            "explicit conflicts do not disappear on early failure",
            conflict["status"] == "version_not_found"
            and any(w["code"] == "version_conflict" for w in conflict["warnings"]),
        )
    for ids in ([react + "@17", nextjs], [nextjs, react + "@17"]):
        prior, _ = call("search", query="cleanup", libraries=ids, version="18.3.1")
        verify(
            "earlier successful selection retains conflict on later failure",
            prior["status"] == "version_not_found"
            and any(
                react in w["message"]
                for w in prior["warnings"]
                if w["code"] == "version_conflict"
            ),
        )
    for args in (
        {"libraries": []},
        {"include": ["composition"]},
        {"include": ["docs", "docs"]},
    ):
        invalid, _ = call("search", query="cleanup", **args)
        verify(
            "unsupported search input is rejected for free",
            invalid.get("error", {}).get("code") == "invalid_arguments"
            and invalid["credits"]["used"] == 0,
        )
    if mode == "direct":
        include = catalog["search"]["inputSchema"]["properties"]["include"]
        verify(
            "discovery reports actual include default",
            include.get("default") == ["docs"]
            and include["items"].get("enum") == ["docs"],
        )
