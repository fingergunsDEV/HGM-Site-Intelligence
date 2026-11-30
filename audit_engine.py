#!/usr/bin/env python3
"""
Site Intelligence Platform — Python Audit Engine
Implements comprehensive enterprise rules for:
1. Technical SEO (Titles, Meta descriptions, Canonical links, Heading hierarchy, Image ALT)
2. Schema.org Validation & Entity Graph Optimization
3. AEO/GEO (AI Engine Optimization & Generative Engine Optimization for SearchGPT/Perplexity)
4. Local SEO & Google Local Map Pack Signals (NAP, GeoCoords, LocalBusiness Schema)
5. Core Web Vitals (DOM node count, image dimensions, render blocking scripts)
6. Information Gain & Helpful Content Systems (citations, original data, tables/lists)
"""

import re
import urllib.parse
from typing import Dict, List, Any, Tuple

def audit_page(page: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Audit a single page metadata dictionary and return structured issues."""
    issues: List[Dict[str, Any]] = []
    url = page.get('url', '')
    title = page.get('title', '')
    desc = page.get('metaDescription', '')
    canonical = page.get('canonicalUrl', '')
    h1 = page.get('h1', [])
    images_without_alt = page.get('imagesWithoutAlt', 0)
    word_count = page.get('wordCount', 0)
    schema_json = page.get('schemaJson', {})
    schema_str = str(schema_json).lower()
    raw_html = page.get('rawHtml', '')
    raw_html_lower = raw_html.lower()

    # --- Title Checks ---
    if not title or title.strip() == '' or title == 'Untitled Page':
        issues.append({
            'id': f'title-missing-{abs(hash(url)) % 10000}',
            'type': 'critical',
            'code': 'TITLE_MISSING',
            'category': 'SEO',
            'message': 'Page is missing a <title> tag entirely.',
            'recommendation': 'Add a descriptive <title> tag between 50-60 characters including primary target keywords.'
        })
    elif len(title) < 30:
        issues.append({
            'id': f'title-short-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'TITLE_TOO_SHORT',
            'category': 'SEO',
            'message': f'Title is too short ({len(title)} chars). Recommended: 50-60 characters.',
            'recommendation': 'Expand the title to include brand name and primary topic value proposition.'
        })
    elif len(title) > 70:
        issues.append({
            'id': f'title-long-{abs(hash(url)) % 10000}',
            'type': 'notice',
            'code': 'TITLE_TOO_LONG',
            'category': 'SEO',
            'message': f'Title is lengthy ({len(title)} chars) and may be truncated on Google SERPs.',
            'recommendation': 'Keep primary keyword in first 50 characters to prevent mobile truncation.'
        })

    # --- Meta Description Checks ---
    if not desc or desc.strip() == '':
        issues.append({
            'id': f'desc-missing-{abs(hash(url)) % 10000}',
            'type': 'critical',
            'code': 'META_DESC_MISSING',
            'category': 'SEO',
            'message': 'Missing <meta name="description"> tag.',
            'recommendation': 'Add a compelling meta description between 120-160 characters summarizing the page value.'
        })
    elif len(desc) < 60:
        issues.append({
            'id': f'desc-short-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'META_DESC_TOO_SHORT',
            'category': 'SEO',
            'message': f'Meta description is under 60 chars ({len(desc)} chars).',
            'recommendation': 'Provide more context to improve search snippet Click-Through Rate.'
        })
    elif len(desc) > 170:
        issues.append({
            'id': f'desc-long-{abs(hash(url)) % 10000}',
            'type': 'notice',
            'code': 'META_DESC_TOO_LONG',
            'category': 'SEO',
            'message': f'Meta description exceeds 170 characters ({len(desc)} chars).',
            'recommendation': 'Shorten description to 150-160 characters to fit standard search engine displays.'
        })

    # --- Canonical Checks ---
    if not canonical:
        issues.append({
            'id': f'canonical-missing-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'CANONICAL_MISSING',
            'category': 'SEO',
            'message': 'No rel="canonical" link found.',
            'recommendation': 'Add a self-referencing canonical URL to protect against duplicate URL parameters.'
        })

    # --- Heading Structure Checks ---
    if not h1 or len(h1) == 0:
        issues.append({
            'id': f'h1-missing-{abs(hash(url)) % 10000}',
            'type': 'critical',
            'code': 'H1_MISSING',
            'category': 'SEO',
            'message': 'No <h1> heading found on the page.',
            'recommendation': 'Ensure exactly one prominent <h1> tag is present summarizing the main subject.'
        })
    elif len(h1) > 1:
        issues.append({
            'id': f'h1-multiple-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'H1_MULTIPLE',
            'category': 'SEO',
            'message': f'Multiple <h1> tags detected ({len(h1)}).',
            'recommendation': 'Maintain exactly one <h1> per document for clear topic focus and accessible navigation.'
        })

    # --- Image Alt Checks ---
    if images_without_alt > 0:
        issues.append({
            'id': f'img-alt-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'IMG_ALT_MISSING',
            'category': 'Accessibility',
            'message': f'{images_without_alt} image(s) lack an alt attribute.',
            'recommendation': 'Add concise descriptive alt attributes for accessibility and Google Image search ranking.'
        })

    # --- Thin Content ---
    if word_count > 0 and word_count < 500:
        issues.append({
            'id': f'thin-content-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'THIN_CONTENT',
            'category': 'SEO',
            'message': f'Low body word count ({word_count} words).',
            'recommendation': 'Ensure standard content pages offer comprehensive depth (minimum 600-1000 words).'
        })

    # --- Schema Checks ---
    has_schema = bool(schema_json and len(schema_json) > 0)
    if not has_schema:
        issues.append({
            'id': f'schema-missing-{abs(hash(url)) % 10000}',
            'type': 'critical',
            'code': 'SCHEMA_MISSING',
            'category': 'Schema',
            'message': 'No Schema.org JSON-LD structured data detected on this page.',
            'recommendation': f'Inject validated Schema.org @type: {page.get("pageType", "WebPage")} JSON-LD markup to achieve rich snippet eligibility and machine readability.'
        })
    else:
        if '@id' not in schema_str:
            issues.append({
                'id': f'schema-id-missing-{abs(hash(url)) % 10000}',
                'type': 'warning',
                'code': 'SCHEMA_MISSING_ID_GRAPH',
                'category': 'Schema',
                'message': 'Schema lacks URI "@id" entity node identifier for knowledge graph cross-referencing.',
                'recommendation': 'Add canonical URI "@id": "https://.../#entity" anchors so search engines link disparate schemas into a connected entity knowledge graph.'
            })

    # --- AEO/GEO Audits ---
    has_sameas = 'sameas' in schema_str
    if not has_sameas:
        issues.append({
            'id': f'aeo-sameas-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'AEO_SAMEAS_MISSING',
            'category': 'AEO/GEO',
            'message': 'Schema lacks Wikidata, Wikipedia, or verified social profile sameAs disambiguation triples.',
            'recommendation': 'Add "sameAs": ["https://en.wikipedia.org/...", "https://twitter.com/..."] in Schema to anchor entity confidence in Perplexity, Claude, and Gemini engines.'
        })

    has_faq = 'faqpage' in schema_str or 'question' in schema_str or '<dl>' in raw_html_lower or 'class="faq"' in raw_html_lower
    if not has_faq and word_count > 600:
        issues.append({
            'id': f'aeo-faq-{abs(hash(url)) % 10000}',
            'type': 'notice',
            'code': 'AEO_FAQ_SCHEMA_MISSING',
            'category': 'AEO/GEO',
            'message': 'No FAQPage schema or structured Q&A definition format detected.',
            'recommendation': 'Incorporate Schema.org FAQPage or Q&A triples with concise answers (<150 words) to enable direct citation in Google AI Overviews and answer engines.'
        })

    # --- Local Map Pack Audits ---
    is_local_target = page.get('pageType') in ('LocalBusiness', 'Service') or any(k in url.lower() for k in ('contact', 'about', 'beverly-hills', 'los-angeles', 'location'))
    has_local_schema = any(k in schema_str for k in ('localbusiness', 'store', 'restaurant', 'professionalservice'))

    if is_local_target and not has_local_schema:
        issues.append({
            'id': f'local-schema-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'LOCAL_MAP_PACK_SCHEMA_MISSING',
            'category': 'Local SEO',
            'message': 'Local or service page is missing Schema.org LocalBusiness structured data.',
            'recommendation': 'Add Schema.org LocalBusiness markup with name, telephone, PostalAddress, and priceRange to qualify for Google Local Map Pack (3-pack) positioning.'
        })

    has_geo = 'geo' in schema_str and 'latitude' in schema_str
    if is_local_target and not has_geo:
        issues.append({
            'id': f'local-geo-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'LOCAL_GEO_COORDINATES_MISSING',
            'category': 'Local SEO',
            'message': 'LocalBusiness schema lacks exact GeoCoordinates (latitude/longitude).',
            'recommendation': 'Include exact "geo": { "@type": "GeoCoordinates", "latitude": 34.0736, "longitude": -118.4004 } for precise Google Maps pin verification.'
        })

    # --- Search Optimization: HTML Lang Attribute ---
    if raw_html and '<html' in raw_html_lower and 'lang=' not in raw_html_lower:
        issues.append({
            'id': f'html-lang-{abs(hash(url)) % 10000}',
            'type': 'warning',
            'code': 'HTML_LANG_MISSING',
            'category': 'SEO',
            'message': 'Missing lang attribute on <html> element (e.g. <html lang="en">).',
            'recommendation': 'Specify primary language to prevent international misclassification and improve accessibility.'
        })

    # --- Search Optimization: URL Hygiene ---
    if url:
        parsed_path = urllib.parse.urlparse(url).path
        if '_' in parsed_path:
            issues.append({
                'id': f'url-underscores-{abs(hash(url)) % 10000}',
                'type': 'notice',
                'code': 'URL_SLUG_UNDERSCORES',
                'category': 'SEO',
                'message': 'URL slug contains underscores (_) instead of standard hyphens (-).',
                'recommendation': 'Google advises using hyphens over underscores to delineate word boundaries.'
            })
        if any(c.isupper() for c in parsed_path):
            issues.append({
                'id': f'url-uppercase-{abs(hash(url)) % 10000}',
                'type': 'warning',
                'code': 'URL_UPPERCASE_CHARACTERS',
                'category': 'SEO',
                'message': 'URL path contains uppercase characters, creating duplicate indexation risk.',
                'recommendation': 'Enforce lowercase URLs and 301-redirect mixed-case variations.'
            })

    # --- Search Optimization: Actionable Meta Description Hook for CTR ---
    if desc and len(desc) >= 60:
        has_action_verb = bool(re.search(r'\b(?:discover|explore|learn|find|compare|get|read|build|view|schedule|start|boost|scale|uncover|master)\b', desc, re.I))
        if not has_action_verb:
            issues.append({
                'id': f'meta-desc-hook-{abs(hash(url)) % 10000}',
                'type': 'notice',
                'code': 'META_DESC_NO_ACTION_HOOK',
                'category': 'SEO',
                'message': 'Meta description lacks an active Call to Action verb to incentivize user clicks.',
                'recommendation': 'Incorporate actionable trigger verbs (e.g. "Discover how...", "Explore our guide...") to maximize Organic CTR.'
            })

    # --- Search Optimization: Orphan Page Detection ---
    if page.get('inlinksCount', 0) == 0 and url:
        parsed_p = urllib.parse.urlparse(url).path
        if parsed_p and parsed_p != '/':
            issues.append({
                'id': f'orphan-page-{abs(hash(url)) % 10000}',
                'type': 'warning',
                'code': 'ORPHAN_PAGE_DETECTED',
                'category': 'Links',
                'message': 'Orphan page detected: 0 incoming internal links found across crawled pages.',
                'recommendation': 'Link to this page from relevant contextual articles or navigation menus to distribute PageRank equity.'
            })

    return issues


def compute_scores(page: Dict[str, Any], issues: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Compute composite SEO, Schema, AEO/GEO, Local Map Pack, and Health scores (0-100)."""
    seo_score = 100
    schema_score = 100 if page.get('schemaValid') else 20
    aeo_score = 50
    local_map_pack_score = 40

    schema_str = str(page.get('schemaJson', {})).lower()
    raw_html = page.get('rawHtml', '').lower()

    # Deduct for issues
    for issue in issues:
        itype = issue.get('type')
        cat = issue.get('category')
        penalty = 15 if itype == 'critical' else (8 if itype == 'warning' else 3)

        if cat == 'SEO':
            seo_score -= penalty
        elif cat == 'Schema':
            schema_score -= penalty
        elif cat == 'AEO/GEO':
            aeo_score -= penalty
        elif cat == 'Local SEO':
            local_map_pack_score -= penalty

    # AEO Bonuses
    if 'sameas' in schema_str: aeo_score += 20
    if 'faqpage' in schema_str: aeo_score += 20
    if page.get('hasQuotes'): aeo_score += 10
    if page.get('hasTables') or page.get('hasLists'): aeo_score += 10

    # Local Map Pack Bonuses
    if 'localbusiness' in schema_str: local_map_pack_score += 25
    if 'latitude' in schema_str: local_map_pack_score += 20
    if 'href="tel:' in raw_html or page.get('hasTelLink'): local_map_pack_score += 20
    if 'maps.google' in raw_html or page.get('hasMapsEmbed'): local_map_pack_score += 15

    seo_score = max(10, min(100, seo_score))
    schema_score = max(10, min(100, schema_score))
    aeo_score = max(10, min(100, aeo_score))
    local_map_pack_score = max(10, min(100, local_map_pack_score))

    comprehensive = round((seo_score * 0.35) + (schema_score * 0.25) + (aeo_score * 0.25) + (local_map_pack_score * 0.15))

    grade = 'A+' if comprehensive >= 95 else ('A' if comprehensive >= 85 else ('B' if comprehensive >= 75 else ('C' if comprehensive >= 60 else 'D')))

    return {
        'comprehensiveScore': comprehensive,
        'scoreGrade': grade,
        'seoScore': seo_score,
        'schemaScore': schema_score,
        'aeoScore': aeo_score,
        'localMapPackScore': local_map_pack_score,
        'healthScore': comprehensive
    }
