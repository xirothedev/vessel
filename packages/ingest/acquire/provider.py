"""Invoked with -I, a replacement environment and a hard Blood process deadline."""

import http.client
import json
import os
import resource
import sys
import tarfile
import zlib


def main():
    resource.setrlimit(resource.RLIMIT_AS, (256 << 20, 256 << 20))
    sys.path.insert(0, os.path.dirname(__file__))
    from docs_site import cancel, docs
    from operations import openapi
    from sources import git, registry
    from transport import Context, Failure, network_error

    ctx = Context(json.loads(os.environ.pop("VESSEL_STEP")))
    try:
        if ctx.job["cancel"]:
            cancel(ctx)
        else:
            {"registry": registry, "git": git, "docs_site": docs, "openapi": openapi}[
                ctx.job["kind"]
            ](ctx)
        encoded = json.dumps(ctx.out, ensure_ascii=False).encode()
        if len(encoded) > 12000000:
            raise Failure("output_limit")
        sys.stdout.buffer.write(encoded)
        return
    except Failure as error:
        result = error
    except (OSError, http.client.HTTPException) as error:
        result = network_error(error)
    except MemoryError:
        result = Failure("memory_limit")
    except (
        ValueError,
        KeyError,
        IndexError,
        TypeError,
        AttributeError,
        RecursionError,
        OverflowError,
        EOFError,
        tarfile.TarError,
        zlib.error,
    ):
        result = Failure("invalid_response")
    ctx.out.update(
        error=result.code,
        retryable=result.retry,
        items=[],
        relations=[],
        spec="",
        cursor="",
    )
    print(json.dumps(ctx.out))


if __name__ == "__main__":
    main()
