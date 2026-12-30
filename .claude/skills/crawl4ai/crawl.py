import argparse, asyncio, base64, io, json, os, sys
from urllib.parse import urlsplit, unquote
from urllib.robotparser import RobotFileParser

import aiohttp

os.environ.setdefault("CRAWL4AI_NO_CLOUD_NOTICE", "1")  # adverts in the output
from crawl4ai import (AsyncUrlSeeder, AsyncWebCrawler, BrowserConfig, CacheMode,
                      CrawlerRunConfig, CrawlResult, DefaultMarkdownGenerator,
                      JsonCssExtractionStrategy, PruningContentFilterLXML,
                      SeedingConfig)
from crawl4ai.deep_crawling import BFSDeepCrawlStrategy
from crawl4ai.egress_policy import set_egress_proxy

PHONE = ("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 "
         "(KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36")


def proxy_env():
    return os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")


def proxy():
    raw = proxy_env()
    if not raw:
        return None
    u = urlsplit(raw)
    cfg = {"server": f"{u.scheme}://{u.hostname}:{u.port}"}
    if u.username:
        cfg.update(username=unquote(u.username),
                   password=unquote(u.password or ""))
    return cfg


def http(user_agent, seconds):
    return aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=seconds),
                                 headers={"User-Agent": user_agent})


class Robots:
    """Replaces Crawl4AI's own robots.txt check, which goes around the proxy
    and allows every page when robots.txt cannot be read. This one uses the
    proxy, and refuses the site then (RFC 9309, 2.3.1)."""

    def __init__(self):
        self.sites = {}

    async def can_fetch(self, url, user_agent="*"):
        u = urlsplit(url)
        site = f"{u.scheme}://{u.netloc}"
        if site not in self.sites:
            self.sites[site] = await self.read(site, user_agent)
        return self.sites[site].can_fetch(user_agent, url)

    async def read(self, site, user_agent):
        rules = RobotFileParser()
        try:
            async with http(user_agent, 20) as session:
                async with session.get(f"{site}/robots.txt",
                                       proxy=proxy_env()) as r:
                    if r.status == 200:
                        text = await r.text(errors="replace")
                        rules.parse(text.splitlines())
                        return rules
                    if 400 <= r.status < 500 and r.status != 429:
                        rules.allow_all = True  # the site has no robots.txt
                        return rules
                    why = f"HTTP {r.status}"
        except (aiohttp.ClientError, asyncio.TimeoutError) as e:
            why = f"{type(e).__name__}: {e}"
        print(f"Not crawling {site}: could not read its robots.txt ({why})",
              file=sys.stderr)
        rules.disallow_all = True
        return rules


async def pdf_text(url, user_agent):
    from pypdf import PdfReader
    async with http(user_agent, 120) as session:
        async with session.get(url, proxy=proxy_env()) as r:
            r.raise_for_status()
            pages = PdfReader(io.BytesIO(await r.read())).pages
    return "\n\n".join(f"[page {n}]\n{p.extract_text()}"
                       for n, p in enumerate(pages, 1))


def headers(r):
    return {k.lower(): v for k, v in (r.response_headers or {}).items()}


def is_pdf(r):
    return ("application/pdf" in headers(r).get("content-type", "")
            or "Download is starting" in (r.error_message or ""))


def problem(r, text):
    """Why this is not the page that was asked for, or None."""
    h = headers(r)
    if "challenge" in (h.get("x-amzn-waf-action"), h.get("cf-mitigated")):
        return "the site answered with a bot check instead of the page"
    if not r.success:
        why = r.error_message.split("Call log:")[0].split("Code context:")[0]
        return why.split("\nError: ")[-1].strip()
    if (r.status_code or 200) >= 400:
        return f"HTTP {r.status_code}"
    if text.strip() in ("", "[]"):
        return (f"nothing found (HTTP {r.status_code}). Check the selector, or "
                "try --wait-for if JavaScript fills the page")


def show(r, form):
    if form == "main":
        return r.markdown.fit_markdown
    if form == "html":
        return r.html
    if form == "links":
        return "\n".join(f"{x['href']}\t{(x.get('text') or '').strip()}"
                         for x in r.links["internal"] + r.links["external"])
    if form in ("tables", "metadata"):
        return json.dumps(getattr(r, form), ensure_ascii=False, indent=1)
    if form == "fields":
        return r.extracted_content
    return r.markdown


def fields(each, wanted):
    out = []
    for f in wanted:
        name, _, css = f.partition("=")
        css, _, attribute = css.partition("@")
        out.append({"name": name, "selector": css, "type": "attribute",
                    "attribute": attribute} if attribute else
                   {"name": name, "selector": css, "type": "text"})
    return JsonCssExtractionStrategy(
        {"name": "items", "baseSelector": each, "fields": out})


async def site_map(url, limit):
    set_egress_proxy(proxy_env())
    async with AsyncUrlSeeder() as seeder:
        found = await seeder.urls(urlsplit(url).netloc, SeedingConfig(
            source="sitemap", max_urls=limit, force=True))
    print("\n".join(x["url"] for x in found) or "FAILED: no sitemap found")
    return bool(found)


async def main():
    p = argparse.ArgumentParser()
    p.add_argument("url", nargs="+")
    p.add_argument("--pages", type=int, default=1,
                   help="follow links from the page, up to this many pages")
    p.add_argument("--wait-for", help="css:SELECTOR or js:FUNCTION")
    p.add_argument("--format", default="markdown", choices=[
        "markdown", "main", "html", "links", "tables", "metadata"])
    p.add_argument("--select", help="keep only this part of the page (CSS)")
    p.add_argument("--each", help="CSS of a repeated item, with --field")
    p.add_argument("--field", action="append", metavar="NAME=CSS[@ATTR]")
    p.add_argument("--scroll", action="store_true", help="scroll to the end")
    p.add_argument("--js", help="JavaScript to run on the page first")
    p.add_argument("--mobile", action="store_true")
    p.add_argument("--screenshot", metavar="FILE.png")
    p.add_argument("--map", type=int, metavar="MAX",
                   help="list addresses from the site's sitemap instead")
    a = p.parse_args()

    if a.map:
        return await site_map(a.url[0], a.map)

    # Crawl4AI ignores certificate errors unless told not to
    options = dict(headless=True, channel="chrome", chrome_channel="chrome",
                   proxy_config=proxy(), ignore_https_errors=False,
                   verbose=False)
    if a.mobile:
        options.update(user_agent=PHONE, viewport_width=412,
                       viewport_height=915)
    browser = BrowserConfig(**options)
    opts = dict(cache_mode=CacheMode.BYPASS, check_robots_txt=True,
                wait_for=a.wait_for, wait_for_timeout=20000,
                css_selector=a.select, js_code_before_wait=a.js,
                scan_full_page=a.scroll, scroll_delay=0.5, max_scroll_steps=60,
                screenshot=bool(a.screenshot),
                verbose=False)
    if a.format == "main":
        opts["markdown_generator"] = DefaultMarkdownGenerator(
            content_filter=PruningContentFilterLXML())
    if a.each:
        a.format = "fields"
        opts["extraction_strategy"] = fields(a.each, a.field or [])
    if a.pages > 1:
        opts["deep_crawl_strategy"] = BFSDeepCrawlStrategy(
            max_depth=2, max_pages=a.pages)

    robots, worked = Robots(), 0
    async with AsyncWebCrawler(config=browser) as crawler:
        crawler.robots_parser = robots
        for url in a.url:
            results = await crawler.arun(url, config=CrawlerRunConfig(**opts))
            if isinstance(results, CrawlResult):  # robots.txt refuses the page
                results = [results]
            for r in results:
                print(f"\n## {r.url}\n")
                end = r.redirected_url or r.url
                if not await robots.can_fetch(end, browser.user_agent):
                    print(f"FAILED: Access denied by robots.txt ({end})")
                    continue
                if is_pdf(r):
                    text, why = await pdf_text(end, browser.user_agent), None
                else:
                    text = (show(r, a.format) or "") if r.success else ""
                    why = problem(r, text)
                if why:
                    print("FAILED:", why)
                    continue
                print(text)
                worked += 1
                if a.screenshot and r.screenshot:
                    folder, name = os.path.split(a.screenshot)
                    if worked > 1:
                        name = f"{worked}-{name}"
                    name = os.path.join(folder, name)
                    with open(name, "wb") as f:
                        f.write(base64.b64decode(r.screenshot))
                    print(f"\nScreenshot: {name}")
    return worked > 0


if __name__ == "__main__":
    sys.exit(0 if asyncio.run(main()) else 1)
