"""Read-only composition path regressions against the release CLI."""

import json


def snapshot(root):
    return {
        p.relative_to(root): (
            p.lstat().st_ino,
            p.lstat().st_mode,
            str(p.readlink())
            if p.is_symlink()
            else p.read_bytes()
            if p.is_file()
            else None,
        )
        for p in root.rglob("*")
    }


def provenance(cli, root):
    def read(*args, **options):
        before = snapshot(root)
        result = cli(*args, **options)
        assert snapshot(root) == before, "composition changed its input root"
        return result

    cmd = ("composition", "resolve")
    manifests, locks = [], []
    for n in (1, 2):
        folder = root / f"app{n}"
        folder.mkdir()
        manifest, lock = folder / "package.json", folder / "package-lock.json"
        manifest.write_text('{"dependencies":{"widget":"*"}}')
        lock.write_text(
            json.dumps({"packages": {"node_modules/widget": {"version": f"{n}.0.0"}}})
        )
        manifests.extend(["--manifest", manifest])
        locks.extend(["--lockfile", lock])
        for flags in (manifests[-2:] + locks[-2:], ["--workspace", folder]):
            answer = read(*cmd, *flags, VESSEL_ALLOWED_ROOTS=str(root))
            assert read(*cmd, *flags, VESSEL_ALLOWED_ROOTS=f"{root}/") == answer
            assert (
                read(*cmd, *flags, VESSEL_ALLOWED_ROOTS=f"{folder}/")["composition"][
                    "edges"
                ][0]["resolvedVersion"]
                == f"{n}.0.0"
            )
            edge = answer["composition"]["edges"][0]
            assert edge["sourcePath"] == f"app{n}/package.json"
            assert edge["resolvedVersion"] == f"{n}.0.0"
            assert str(root) not in json.dumps(answer)
        assert read(
            *cmd, "--workspace", f"{folder}/", VESSEL_ALLOWED_ROOTS=f"{root}/"
        ) == read(*cmd, "--workspace", folder, VESSEL_ALLOWED_ROOTS=str(root))
    link = root / "link"
    link.symlink_to(folder)
    for path in (link, folder):
        for flags in (("--workspace", path), ("--manifest", path / "package.json")):
            allowed = root if path == link else root / "app"
            err = read(*cmd, *flags, VESSEL_ALLOWED_ROOTS=f"{allowed}/", code=4)
            assert err["error"]["code"] == "workspace_path_denied"
    rows = read(*cmd, *manifests)["composition"]["edges"]
    assert {r["sourcePath"] for r in rows} == {"app1/package.json", "app2/package.json"}
    for flags in (manifests + locks, manifests[:2] + locks[2:], manifests + locks[:2]):
        assert read(*cmd, *flags, code=2)["error"]["code"] == "invalid_manifest"
