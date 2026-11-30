#!/usr/bin/env python3
"""
Site Intelligence Platform — Python Crawler Engine
Enterprise-grade SEO, AEO/GEO, and Schema crawler with zero external dependencies.
Uses Python 3 standard library (urllib.request, html.parser, concurrent.futures, json).
"""

import urllib.request
import urllib.parse
import urllib.error
import re
import json
import gzip
import time
from html.parser import HTMLParser
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Dict, List, Any, Optional, Set, Tuple

class MetaTagParser(HTMLParser):
    """Robust HTML parser extracting SEO, Schema, and structural metadata."""
    def __init__(self, base_url: str):
        super().__init__()
        self.base_url = base_url
        self.title: str = ""
        self.in_title: bool = False
        self.meta_description: str = ""
        self.canonical_url: str = ""
        self.h1_list: List[str] = []
        self.h2_list: List[str] = []
        self.in_h1: bool = False
        self.in_h2: bool = False
        self.current_h1: List[str] = []
        self.current_h2: List[str] = []
        self.og_title: str = ""
        self.og_description: str = ""
        self.og_image: str = ""
        self.og_url: str = ""
        self.twitter_card: str = ""
        self.viewport: str = ""
        self.charset: str = ""
        self.robots: str = ""
        self.images_total: int = 0
        self.images_without_alt: int = 0
        self.images_without_dimensions: int = 0
        self.links: List[str] = []
        self.schema_scripts: List[str] = []
        self.in_schema_script: bool = False
        self.current_schema_content: List[str] = []
        self.body_text_parts: List[str] = []
        self.in_body: bool = False
        self.in_script_or_style: bool = False
        self.dom_nodes_count: int = 0
        self.has_quotes: bool = False
        self.has_code: bool = False
        self.has_tables: bool = False
        self.has_lists: bool = False
        self.has_maps_embed: bool = False
        self.has_tel_link: bool = False
        self.headings_sequence: List[str] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]):
        self.dom_nodes_count += 1
        attr_dict = {k.lower(): (v or "") for k, v in attrs}
        tag_lower = tag.lower()

        if tag_lower == 'body':
            self.in_body = True
        elif tag_lower in ('script', 'style', 'noscript'):
            self.in_script_or_style = True
            if tag_lower == 'script' and attr_dict.get('type') == 'application/ld+json':
                self.in_schema_script = True
                self.current_schema_content = []

        if tag_lower == 'title':
            self.in_title = True
        elif tag_lower == 'h1':
            self.in_h1 = True
            self.current_h1 = []
            self.headings_sequence.append('h1')
        elif tag_lower == 'h2':
            self.in_h2 = True
            self.current_h2 = []
            self.headings_sequence.append('h2')
        elif tag_lower in ('h3', 'h4', 'h5', 'h6'):
            self.headings_sequence.append(tag_lower)
        elif tag_lower == 'meta':
            name = attr_dict.get('name', '').lower()
            prop = attr_dict.get('property', '').lower()
            content = attr_dict.get('content', '')

            if name == 'description':
                self.meta_description = content
            elif name == 'viewport':
                self.viewport = content
            elif name == 'robots':
                self.robots = content
            elif name == 'twitter:card':
                self.twitter_card = content
            elif prop == 'og:title':
                self.og_title = content
            elif prop == 'og:description':
                self.og_description = content
            elif prop == 'og:image':
                self.og_image = content
            elif prop == 'og:url':
                self.og_url = content
            elif 'charset' in attr_dict:
                self.charset = attr_dict['charset']
        elif tag_lower == 'link':
            rel = attr_dict.get('rel', '').lower()
            href = attr_dict.get('href', '')
            if rel == 'canonical':
                self.canonical_url = urllib.parse.urljoin(self.base_url, href)
        elif tag_lower == 'img':
            self.images_total += 1
            if 'alt' not in attr_dict or not attr_dict['alt'].strip():
                self.images_without_alt += 1
            if 'width' not in attr_dict or 'height' not in attr_dict:
                self.images_without_dimensions += 1
        elif tag_lower == 'a':
            href = attr_dict.get('href', '').strip()
            if href.startswith('tel:'):
                self.has_tel_link = True
            elif href and not href.startswith(('javascript:', 'mailto:', '#')):
                full_url = urllib.parse.urljoin(self.base_url, href)
                self.links.append(full_url)
        elif tag_lower in ('blockquote', 'q'):
            self.has_quotes = True
        elif tag_lower in ('code', 'pre'):
            self.has_code = True
        elif tag_lower == 'table':
            self.has_tables = True
        elif tag_lower in ('ul', 'ol', 'dl'):
            self.has_lists = True
        elif tag_lower == 'iframe':
            src = attr_dict.get('src', '').lower()
            if 'google.com/maps' in src or 'maps.google' in src:
                self.has_maps_embed = True

    def handle_endtag(self, tag: str):
        tag_lower = tag.lower()
        if tag_lower == 'title':
            self.in_title = False
        elif tag_lower == 'h1':
            self.in_h1 = False
            text = ' '.join(self.current_h1).strip()
            if text:
                self.h1_list.append(text)
        elif tag_lower == 'h2':
            self.in_h2 = False
            text = ' '.join(self.current_h2).strip()
            if text:
                self.h2_list.append(text)
        elif tag_lower == 'script':
            self.in_script_or_style = False
            if self.in_schema_script:
                self.in_schema_script = False
                raw_json = ''.join(self.current_schema_content).strip()
                if raw_json:
                    self.schema_scripts.append(raw_json)
        elif tag_lower == 'style':
            self.in_script_or_style = False
        elif tag_lower == 'body':
            self.in_body = False

    def handle_data(self, data: str):
        if self.in_title:
            self.title += data
        elif self.in_h1:
            self.current_h1.append(data)
        elif self.in_h2:
            self.current_h2.append(data)
        elif self.in_schema_script:
            self.current_schema_content.append(data)
        elif self.in_body and not self.in_script_or_style:
            cleaned = data.strip()
            if cleaned:
                self.body_text_parts.append(cleaned)


def fetch_url(url: str, timeout: int = 12) -> Tuple[int, str, float]:
    """Fetch URL with custom User-Agent, handling gzip and redirect chains."""
    start_time = time.time()
    req = urllib.request.Request(
        url,
        headers={
            'User-Agent': 'Mozilla/5.0 (compatible; SiteIntelligenceBot/1.0; +https://siteintelligence.io/bot)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Encoding': 'gzip, deflate',
        }
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            status_code = response.getcode()
            raw_bytes = response.read()
            if response.info().get('Content-Encoding') == 'gzip':
                try:
                    raw_bytes = gzip.decompress(raw_bytes)
                except Exception:
                    pass
            charset = response.headers.get_content_charset() or 'utf-8'
            html = raw_bytes.decode(charset, errors='replace')
            elapsed_ms = (time.time() - start_time) * 1000
            return status_code, html, elapsed_ms
    except urllib.error.HTTPError as e:
        elapsed_ms = (time.time() - start_time) * 1000
        return e.code, "", elapsed_ms
    except Exception as e:
        elapsed_ms = (time.time() - start_time) * 1000
        return 0, "", elapsed_ms


def parse_sitemap(sitemap_url: str, max_urls: int = 250) -> List[str]:
    """Parse XML sitemap or sitemap index with fallback regex extraction."""
    status, xml_content, _ = fetch_url(sitemap_url)
    if status != 200 or not xml_content:
        return []

    # Check for sitemap index with nested sitemaps
    sub_sitemaps = re.findall(r'<sitemap>\s*<loc>([^<]+)</loc>', xml_content, re.IGNORECASE)
    if sub_sitemaps:
        urls: List[str] = []
        for sub in sub_sitemaps[:5]:
            sub_urls = parse_sitemap(sub.strip(), max_urls=max_urls - len(urls))
            urls.extend(sub_urls)
            if len(urls) >= max_urls:
                break
        return urls[:max_urls]

    # Extract regular page URLs
    page_urls = re.findall(r'<url>\s*<loc>([^<]+)</loc>', xml_content, re.IGNORECASE)
    cleaned = [u.strip() for u in page_urls if u.strip().startswith('http')]
    return cleaned[:max_urls]


def crawl_page(url: str, base_host: str) -> Dict[str, Any]:
    """Crawl a single page and compile structured metadata."""
    status, html, load_time = fetch_url(url)
    if status != 200 or not html:
        return {
            'url': url,
            'title': 'Failed to Load',
            'metaDescription': '',
            'canonicalUrl': '',
            'h1': [],
            'h2': [],
            'statusCode': status,
            'loadTimeMs': round(load_time, 1),
            'wordCount': 0,
            'pageType': 'WebPage',
            'issues': [{
                'id': f'err-http-{status}',
                'type': 'critical',
                'code': 'HTTP_ERROR_STATUS',
                'category': 'SEO',
                'message': f'Server returned non-200 HTTP status code: {status}',
                'recommendation': 'Verify server configuration and page routing.'
            }],
            'schemaValid': False,
            'schemaJson': {},
            'extractedLinks': [],
            'inlinksCount': 0,
            'outlinksCount': 0,
            'imagesWithoutAlt': 0,
            'totalImages': 0,
            'healthScore': 0
        }

    parser = MetaTagParser(url)
    try:
        parser.feed(html)
    except Exception:
        pass

    # Extract Schema JSON-LD
    schema_json: Dict[str, Any] = {}
    schema_valid = False
    for script_text in parser.schema_scripts:
        try:
            parsed = json.loads(script_text)
            if isinstance(parsed, dict):
                schema_json = parsed
                schema_valid = True
                break
            elif isinstance(parsed, list) and len(parsed) > 0 and isinstance(parsed[0], dict):
                schema_json = parsed[0]
                schema_valid = True
                break
        except Exception:
            continue

    body_text = ' '.join(parser.body_text_parts)
    words = re.findall(r'\b\w+\b', body_text)
    word_count = len(words)

    # Determine page type
    page_type = 'WebPage'
    if '/blog' in url or '/article' in url or '/guide' in url:
        page_type = 'TechArticle'
    elif any(k in url for k in ('/service', '/services', '/offerings')):
        page_type = 'Service'
    elif any(k in url for k in ('/contact', '/about', '/location', 'beverly-hills', 'los-angeles')):
        page_type = 'LocalBusiness'

    # Filter internal links
    internal_links = []
    for link in parser.links:
        parsed_link = urllib.parse.urlparse(link)
        if parsed_link.netloc == base_host:
            clean_link = urllib.parse.urlunparse((parsed_link.scheme, parsed_link.netloc, parsed_link.path, '', '', ''))
            internal_links.append(clean_link)

    return {
        'url': url,
        'title': parser.title.strip() or 'Untitled Page',
        'metaDescription': parser.meta_description.strip(),
        'canonicalUrl': parser.canonical_url.strip(),
        'h1': parser.h1_list,
        'h2': parser.h2_list,
        'ogTitle': parser.og_title.strip(),
        'ogDescription': parser.og_description.strip(),
        'ogImage': parser.og_image.strip(),
        'ogUrl': parser.og_url.strip(),
        'twitterCard': parser.twitter_card.strip(),
        'viewport': parser.viewport.strip(),
        'charset': parser.charset.strip(),
        'robots': parser.robots.strip(),
        'wordCount': word_count,
        'statusCode': status,
        'loadTimeMs': round(load_time, 1),
        'pageType': page_type,
        'schemaValid': schema_valid,
        'schemaJson': schema_json,
        'extractedLinks': list(set(internal_links)),
        'imagesWithoutAlt': parser.images_without_alt,
        'totalImages': parser.images_total,
        'domNodesCount': parser.dom_nodes_count,
        'imagesMissingDimensions': parser.images_without_dimensions,
        'hasQuotes': parser.has_quotes,
        'hasCode': parser.has_code,
        'hasTables': parser.has_tables,
        'hasLists': parser.has_lists,
        'hasMapsEmbed': parser.has_maps_embed,
        'hasTelLink': parser.has_tel_link,
        'rawHtml': html
    }


def crawl_site(sitemap_url: str, concurrency: int = 6, max_pages: int = 150) -> List[Dict[str, Any]]:
    """Execute concurrent crawl across URLs discovered from sitemap."""
    print(f"[*] Discovering URLs from sitemap: {sitemap_url}")
    urls = parse_sitemap(sitemap_url, max_urls=max_pages)
    if not urls:
        parsed_sitemap = urllib.parse.urlparse(sitemap_url)
        base = f"{parsed_sitemap.scheme}://{parsed_sitemap.netloc}"
        urls = [base, f"{base}/about", f"{base}/contact", f"{base}/services", f"{base}/blog"]

    base_host = urllib.parse.urlparse(urls[0]).netloc
    print(f"[*] Crawling {len(urls)} pages with concurrency={concurrency} ...")

    results: List[Dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=concurrency) as executor:
        future_map = {executor.submit(crawl_page, url, base_host): url for url in urls}
        for future in as_completed(future_map):
            try:
                page_data = future.result()
                results.append(page_data)
                print(f"[OK] Crawled {page_data['url']} ({page_data['statusCode']}) - {page_data['wordCount']} words")
            except Exception as e:
                url = future_map[future]
                print(f"[ERR] Failed to crawl {url}: {e}")

    # Compute inlinks
    inlinks_tally: Dict[str, int] = {p['url']: 0 for p in results}
    for page in results:
        for outlink in page.get('extractedLinks', []):
            if outlink in inlinks_tally:
                inlinks_tally[outlink] += 1

    for page in results:
        page['inlinksCount'] = inlinks_tally.get(page['url'], 0)
        page['outlinksCount'] = len(page.get('extractedLinks', []))

    return results


if __name__ == '__main__':
    import sys
    target_sitemap = sys.argv[1] if len(sys.argv) > 1 else 'https://holisticgrowthmarketing.com/sitemap.xml'
    pages = crawl_site(target_sitemap, concurrency=5, max_pages=15)
    print(f"\n[DONE] Crawled {len(pages)} pages successfully.")
