import hashlib
import re
import time
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit
from urllib.robotparser import RobotFileParser

from transport import Failure, check_source, clean, origin, require, safe_path

EXCLUDE = r"(?i)/(auth|search|admin|blog|pricing|login|marketing)(/|$)"


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.truncated = False
        self.body = []
        self.title = []
        self.skip = ""
        self.heading = False

    def handle_starttag(self, tag, attrs):
        if tag == "a" and self.skip in ("", "nav"):
            if len(self.links) < 2048:
                self.links.append(dict(attrs).get("href") or "")
            else:
                self.truncated = True
        if self.skip:
            return
        if tag in ("script", "style", "nav", "footer", "noscript", "template"):
            self.skip = tag
        if tag == "title":
            self.heading = True
        if tag in ("p", "br", "div", "li", "pre"):
            self.body.append("\n")
        if tag in ("h1", "h2", "h3", "h4"):
            self.body.append("\n" + "#" * int(tag[1]) + " ")

    def handle_endtag(self, tag):
        if tag == self.skip:
            self.skip = ""
        if tag == "title":
            self.heading = False
        if tag in ("h1", "h2", "h3", "h4"):
            self.body.append("\n")

    def handle_data(self, data):
        if self.skip:
            return
        if self.heading:
            self.title.append(data)
        else:
            self.body.append(data)


def eligible(root, url):
    if "?" in url or "#" in url or len(url) > 2048 or not re.fullmatch(r"[!-~]+", url):
        return False
    if not (
        url.rstrip("/") == root.rstrip("/") or url.startswith(root.rstrip("/") + "/")
    ):
        return False
    path = urlsplit(url).path
    return safe_path(path[1:].removesuffix("/")) and not re.search(EXCLUDE, path)


def record(ctx, url, title, content):
    content = clean(content).strip()
    require(content, "empty_page")
    hashes = ctx.state.setdefault("hashes", [])
    digest = hashlib.sha256(content.encode()).hexdigest()
    if digest in hashes:
        ctx.out["duplicates"] += 1
    else:
        hashes.append(digest)
        ctx.item(url, title, content, url)


def direct(ctx, root):
    state = ctx.state
    queue = state.setdefault("queue", [[root, 0]])
    url, depth = queue.pop(0)
    seen = state.setdefault("seen", [])
    seen.append(url.rstrip("/"))
    ctx.out["attempts"] = 1
    robots = RobotFileParser()
    rules = ctx.fetch(origin(root) + "/robots.txt", robots=True, limit=131072).decode()
    robots.parse(rules.splitlines())
    if not robots.can_fetch("Vessel", url):
        require(depth > 0, "robots_denied")
        ctx.out.update(warning="partial_failure", failures=1)
        if queue:
            ctx.more()
        return
    delay = int(robots.crawl_delay("Vessel") or 1)
    require(delay <= 3, "crawl_delay_exceeded")
    time.sleep(delay)
    try:
        text = ctx.fetch(url, limit=1048576).decode()
        page = Page()
        if text.lstrip().startswith("<"):
            page.feed(text)
            page.close()
            text = "\n".join(
                line.strip() for line in "".join(page.body).splitlines() if line.strip()
            )
        if text.strip():
            record(ctx, url, "".join(page.title) or urlsplit(url).path, text)
        state["consecutive"] = 0
        if depth < ctx.job["depth"]:
            if page.truncated:
                ctx.out["warning"] = "link_limit"
            known = set(seen) | {link.rstrip("/") for link, _ in queue}
            for link in page.links:
                target = urljoin(url, link).split("#")[0].split("?")[0]
                key = target.rstrip("/")
                if key in known or not eligible(root, target):
                    continue
                if len(known) >= ctx.job["pages"]:
                    ctx.out["warning"] = "page_limit"
                    break
                known.add(key)
                queue.append((target, depth + 1))
    except Failure as error:
        if depth == 0 or error.code == "byte_limit":
            raise
        # Discovery can precede the first document, but not bypass policy errors.
        if not state.get("hashes") and error.code not in (
            "source_missing",
            "upstream_busy",
            "access_denied",
            "redirect_denied",
            "truncated_response",
        ):
            raise
        state["consecutive"] = state.get("consecutive", 0) + 1
        state["failed"] = state.get("failed", 0) + 1
        ctx.out.update(warning="partial_failure", failures=1)
        if error.code == "redirect_denied":
            state["redirects"] = state.get("redirects", 0) + 1
        if state["consecutive"] >= 2 or state.get("redirects", 0) >= 2:
            return
    if len(seen) >= 4 and state.get("failed", 0) * 2 >= len(seen):
        ctx.out["warning"] = "partial_failure"
    elif len(seen) >= 6 and len(state.get("hashes", [])) * 2 <= len(seen) and queue:
        ctx.out["warning"] = "saturation"
    elif queue:
        ctx.more()


def docs(ctx):
    root = check_source(ctx)
    version = ctx.job["version"]
    require(
        version != "0.0.0"
        and {version, "v" + version}.intersection(urlsplit(root).path.split("/")),
        "version_prefix_required",
    )
    require(eligible(root, root), "invalid_prefix")
    ctx.out.update(version=version, version_source="docs.version_prefix")
    if ctx.cfg["use_firecrawl"]:
        from sidecar import crawl

        crawl(ctx, root)
    else:
        direct(ctx, root)


def cancel(ctx):
    require(re.fullmatch("[a-zA-Z0-9_-]{1,100}", ctx.job["cancel"]))
    ctx.fetch(
        ctx.cfg["firecrawl"] + "/v2/crawl/" + ctx.job["cancel"],
        method="DELETE",
        sidecar=True,
    )
