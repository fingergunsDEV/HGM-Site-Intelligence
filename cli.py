#!/usr/bin/env python3
"""
Site Intelligence Platform — Python CLI Tool
Run enterprise SEO and Schema crawls directly from your terminal.

Usage:
  python3 cli.py --sitemap https://holisticgrowthmarketing.com/sitemap.xml --output results.json --pages 20
"""

import argparse
import json
import sys
from crawler import crawl_site
from audit_engine import audit_page, compute_scores
from html_fixer import fix_html

def main():
    parser = argparse.ArgumentParser(description="Site Intelligence Platform CLI Crawler & Auditor")
    parser.add_argument("--sitemap", type=str, default="https://holisticgrowthmarketing.com/sitemap.xml", help="URL of XML sitemap")
    parser.add_argument("--pages", type=int, default=25, help="Maximum pages to crawl")
    parser.add_argument("--threads", type=int, default=6, help="Concurrent crawl workers")
    parser.add_argument("--output", type=str, default="audit_report.json", help="Path to write JSON report")
    parser.add_argument("--fix-html", action="store_true", help="Generate remediated clean HTML for each page")

    args = parser.parse_args()

    print(f"\n=======================================================")
    print(f" Site Intelligence Platform CLI")
    print(f" Target Sitemap: {args.sitemap}")
    print(f" Max Pages:      {args.pages}")
    print(f" Concurrency:    {args.threads}")
    print(f" Output File:    {args.output}")
    print(f"=======================================================\n")

    pages = crawl_site(args.sitemap, concurrency=args.threads, max_pages=args.pages)

    print("\n[*] Auditing crawled pages against SEO, AEO, and Schema rules...")
    for p in pages:
        p['issues'] = audit_page(p)
        scores = compute_scores(p, p['issues'])
        p.update(scores)
        
        if args.fix_html and p.get('rawHtml'):
            fixed_html, fixes = fix_html(p['rawHtml'], p)
            p['correctedHtml'] = fixed_html
            p['appliedFixes'] = fixes

    avg_score = round(sum(p['comprehensiveScore'] for p in pages) / max(1, len(pages)))
    total_issues = sum(len(p['issues']) for p in pages)
    critical_issues = sum(len([i for i in p['issues'] if i['type'] == 'critical']) for p in pages)

    report = {
        'sitemapUrl': args.sitemap,
        'totalPages': len(pages),
        'summary': {
            'healthScore': avg_score,
            'totalIssues': total_issues,
            'criticalIssues': critical_issues
        },
        'pages': pages
    }

    with open(args.output, 'w', encoding='utf-8') as f:
        json.dump(report, f, indent=2)

    print(f"\n[SUCCESS] Audit Complete!")
    print(f" - Health Score:   {avg_score}/100")
    print(f" - Total Issues:   {total_issues} ({critical_issues} critical)")
    print(f" - Report written: {args.output}\n")

if __name__ == '__main__':
    main()
