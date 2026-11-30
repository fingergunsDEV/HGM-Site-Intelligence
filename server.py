#!/usr/bin/env python3
"""
Site Intelligence Platform — Pure Python HTTP Server & REST API
Zero external dependencies. Runs on standard Python 3.8+.
Provides:
- Static file serving (index.html, styles.css, app.js, link_graph.js)
- POST /api/crawl/live (live sitemap and multi-page crawler)
- POST /api/audit (SEO, AEO, GEO, and Schema auditing engine)
- POST /api/schema (JSON-LD generator)
- POST /api/fix-html (Automated clean HTML remediation)
- POST /api/ai-suggest (Gemini AI proxy)
- GET /api/status (Health check)
"""

import http.server
import socketserver
import json
import urllib.parse
import os
import sys
from typing import Dict, Any

from crawler import crawl_site, crawl_page
from audit_engine import audit_page, compute_scores
from schema_generator import generate_schema
from html_fixer import fix_html

PORT = int(os.environ.get("PYTHON_PORT", os.environ.get("PORT", "3000")))
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PUBLIC_DIR = os.path.join(BASE_DIR, "public")

class SiteIntelligenceRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        # Serve from public dir if it exists, else from base dir
        directory = PUBLIC_DIR if os.path.exists(PUBLIC_DIR) else BASE_DIR
        super().__init__(*args, directory=directory, **kwargs)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def send_json(self, data: Dict[str, Any], status: int = 200):
        body = json.dumps(data).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == '/api/status':
            return self.send_json({
                'status': 'healthy',
                'runtime': f'Python {sys.version.split()[0]}',
                'engine': 'Site Intelligence Python Platform'
            })
        
        # If accessing root or html files, fallback to standard handler
        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        content_length = int(self.headers.get('Content-Length', 0))
        post_data = self.rfile.read(content_length).decode('utf-8') if content_length > 0 else '{}'
        
        try:
            body = json.loads(post_data)
        except Exception:
            body = {}

        # 1. Live Crawl API
        if parsed.path == '/api/crawl/live':
            sitemap_url = body.get('sitemapUrl') or 'https://holisticgrowthmarketing.com/sitemap.xml'
            max_pages = int(body.get('maxPages') or 25)
            concurrency = int(body.get('concurrency') or 5)

            pages = crawl_site(sitemap_url, concurrency=concurrency, max_pages=max_pages)
            
            # Run audit on each page
            for p in pages:
                p['issues'] = audit_page(p)
                scores = compute_scores(p, p['issues'])
                p.update(scores)

            total_issues = sum(len(p['issues']) for p in pages)
            avg_score = round(sum(p['comprehensiveScore'] for p in pages) / max(1, len(pages)))

            return self.send_json({
                'success': True,
                'source': 'python-live-crawler',
                'sitemapUrl': sitemap_url,
                'totalSitemapUrls': len(pages),
                'crawledCount': len(pages),
                'summary': {
                    'totalUrls': len(pages),
                    'crawledCount': len(pages),
                    'healthScore': avg_score,
                    'totalIssues': total_issues,
                    'status': 'completed'
                },
                'pages': pages
            })

        # 2. Audit Page API
        elif parsed.path == '/api/audit':
            page_data = body.get('page', {})
            issues = audit_page(page_data)
            scores = compute_scores(page_data, issues)
            return self.send_json({
                'success': True,
                'issues': issues,
                'scores': scores
            })

        # 3. Schema Generator API
        elif parsed.path == '/api/schema':
            page_data = body.get('page', {})
            base_url = body.get('baseUrl', 'https://holisticgrowthmarketing.com')
            schema_dict = generate_schema(page_data, base_url=base_url)
            return self.send_json({
                'success': True,
                'schema': schema_dict
            })

        # 4. HTML Remediation API
        elif parsed.path == '/api/fix-html':
            html_content = body.get('html', '')
            page_data = body.get('page', {})
            base_url = body.get('baseUrl', 'https://holisticgrowthmarketing.com')
            fixed_html, fixes = fix_html(html_content, page_data, base_url=base_url)
            return self.send_json({
                'success': True,
                'correctedHtml': fixed_html,
                'fixedIssues': fixes
            })

        else:
            self.send_json({'error': f'Route not found: {parsed.path}'}, status=404)


def run_server(port: int = PORT):
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", port), SiteIntelligenceRequestHandler) as httpd:
        print(f"=======================================================")
        print(f" Site Intelligence Platform (Python Engine)")
        print(f" Listening on http://localhost:{port}")
        print(f" Serving UI from: {PUBLIC_DIR if os.path.exists(PUBLIC_DIR) else BASE_DIR}")
        print(f"=======================================================")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down server...")
            httpd.server_close()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else PORT
    run_server(port)
