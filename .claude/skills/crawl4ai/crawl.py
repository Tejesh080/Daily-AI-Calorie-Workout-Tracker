import argparse, asyncio, os, sys
from urllib.parse import urlsplit, unquote
from urllib.robotparser import RobotFileParser

import aiohttp
from crawl4ai import (AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig,
                      CrawlResult)
from crawl4ai.deep_crawling import BFSDeepCrawlStrategy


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
            async with aiohttp.ClientSession(
                    timeout=aiohttp.ClientTimeout(total=20),
                    headers={"User-Agent": user_agent}) as session:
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


async def main():
    p = argparse.ArgumentParser()
    p.add_argument("url")
    p.add_argument("--pages", type=int, default=1)
    p.add_argument("--wait-for")
    a = p.parse_args()

    # Crawl4AI ignores certificate errors unless told not to
    browser = BrowserConfig(headless=True, channel="chrome",
                            chrome_channel="chrome", proxy_config=proxy(),
                            ignore_https_errors=False)
    opts = dict(cache_mode=CacheMode.BYPASS, check_robots_txt=True,
                wait_for=a.wait_for)
    if a.pages > 1:
        opts["deep_crawl_strategy"] = BFSDeepCrawlStrategy(
            max_depth=2, max_pages=a.pages)

    async with AsyncWebCrawler(config=browser) as crawler:
        crawler.robots_parser = Robots()
        results = await crawler.arun(a.url, config=CrawlerRunConfig(**opts))
        if isinstance(results, CrawlResult):  # a page that robots.txt refuses
            results = [results]
        for r in results:
            print(f"\n## {r.url}\n")
            print(r.markdown if r.success else f"FAILED: {r.error_message}")


if __name__ == "__main__":
    asyncio.run(main())
