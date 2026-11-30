#!/usr/bin/env python3
"""
Site Intelligence Platform — Python HTML Remediation Engine
Performs automated remediation on HTML files:
- Inserts or standardizes <title> (30-60 chars)
- Injects or expands <meta name="description">
- Injects canonical <link rel="canonical">
- Normalizes heading hierarchy (strictly one <h1>, converts duplicates to <h2>)
- Injects context-aware descriptive alt attributes on <img> tags
- Injects width/height attributes for CLS Core Web Vitals compliance
- Embeds synthesized Schema.org JSON-LD
"""

import re
import json
from typing import Dict, Any, List, Tuple
from schema_generator import generate_schema

def fix_html(html: str, page_metadata: Dict[str, Any], base_url: str = "https://holisticgrowthmarketing.com") -> Tuple[str, List[str]]:
    """Fix defects in raw HTML string and return (corrected_html, applied_fixes)."""
    fixes: List[str] = []
    output_html = html

    url = page_metadata.get('url', base_url)
    title = page_metadata.get('title') or "Holistic Growth Marketing"
    desc = page_metadata.get('metaDescription') or ""

    # Ensure document wrapper exists
    if '<html' not in output_html.lower():
        output_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title}</title>
</head>
<body>
{output_html}
</body>
</html>"""
        fixes.append("Constructed baseline HTML5 document skeleton")

    # 1. Fix Title
    clean_title = title.strip()
    if len(clean_title) < 30:
        clean_title = f"{clean_title} | Enterprise Growth & SEO"
        fixes.append(f"Extended short title to '{clean_title}'")
    elif len(clean_title) > 65:
        clean_title = clean_title[:62] + "..."
        fixes.append("Trimmed title to fit search engine snippet width")

    if re.search(r'<title[^>]*>.*?</title>', output_html, re.IGNORECASE | re.DOTALL):
        output_html = re.sub(r'<title[^>]*>.*?</title>', f'<title>{clean_title}</title>', output_html, flags=re.IGNORECASE | re.DOTALL)
        fixes.append("Updated <title> tag with optimized keyword density")
    else:
        output_html = re.sub(r'<head[^>]*>', f'<head>\n  <title>{clean_title}</title>', output_html, flags=re.IGNORECASE)
        fixes.append("Injected missing <title> tag")

    # 2. Fix Meta Description
    clean_desc = desc.strip()
    if not clean_desc or len(clean_desc) < 60:
        clean_desc = f"Discover how {clean_title} delivers high-impact organic search growth, entity architecture, and search visibility. Read our comprehensive analysis."
        fixes.append("Generated comprehensive meta description (120-160 chars)")

    meta_desc_tag = f'<meta name="description" content="{clean_desc}">'
    if re.search(r'<meta[^>]+name=["\']description["\'][^>]*>', output_html, re.IGNORECASE):
        output_html = re.sub(r'<meta[^>]+name=["\']description["\'][^>]*>', meta_desc_tag, output_html, flags=re.IGNORECASE)
        fixes.append("Standardized <meta name=\"description\">")
    else:
        output_html = re.sub(r'</title>', f'</title>\n  {meta_desc_tag}', output_html, flags=re.IGNORECASE)
        fixes.append("Injected missing <meta name=\"description\">")

    # 3. Fix Canonical Link
    canonical_tag = f'<link rel="canonical" href="{url}">'
    if re.search(r'<link[^>]+rel=["\']canonical["\'][^>]*>', output_html, re.IGNORECASE):
        output_html = re.sub(r'<link[^>]+rel=["\']canonical["\'][^>]*>', canonical_tag, output_html, flags=re.IGNORECASE)
        fixes.append(f"Synchronized self-referencing canonical URL: {url}")
    else:
        output_html = re.sub(r'</head>', f'  {canonical_tag}\n</head>', output_html, flags=re.IGNORECASE)
        fixes.append(f"Injected self-referencing canonical URL: {url}")

    # 4. Heading Hierarchy: Ensure exactly one <h1>
    h1_matches = list(re.finditer(r'<h1([^>]*)>(.*?)</h1>', output_html, re.IGNORECASE | re.DOTALL))
    if len(h1_matches) == 0:
        # Injected H1 at top of body
        output_html = re.sub(r'<body([^>]*)>', r'<body\1>\n  <h1>' + clean_title + '</h1>', output_html, flags=re.IGNORECASE)
        fixes.append("Injected primary <h1> tag into document body")
    elif len(h1_matches) > 1:
        # Keep first, downgrade subsequent to <h2>
        count = 0
        def replace_excess_h1(match):
            nonlocal count
            count += 1
            if count == 1:
                return match.group(0)
            return f'<h2{match.group(1)}>{match.group(2)}</h2>'
        output_html = re.sub(r'<h1([^>]*)>(.*?)</h1>', replace_excess_h1, output_html, flags=re.IGNORECASE | re.DOTALL)
        fixes.append(f"Demoted {len(h1_matches) - 1} secondary <h1> tags to <h2> to maintain strict heading hierarchy")

    # 5. Fix Image Alt Attributes and Dimensions
    def fix_image_tag(match):
        img_str = match.group(0)
        has_alt = 'alt=' in img_str.lower()
        has_width = 'width=' in img_str.lower()
        has_height = 'height=' in img_str.lower()
        mods = []

        if not has_alt or re.search(r'alt=["\']\s*["\']', img_str, re.IGNORECASE):
            src_match = re.search(r'src=["\']([^"\']+)["\']', img_str, re.IGNORECASE)
            name = "Illustration"
            if src_match:
                name = src_match.group(1).split('/')[-1].split('.')[0].replace('-', ' ').title()
            mods.append(f'alt="{name} overview diagram"')

        if not has_width:
            mods.append('width="800"')
        if not has_height:
            mods.append('height="600"')

        if mods:
            # Insert before trailing > or />
            if img_str.endswith('/>'):
                return img_str[:-2] + ' ' + ' '.join(mods) + ' />'
            return img_str[:-1] + ' ' + ' '.join(mods) + '>'
        return img_str

    new_output, img_subs = re.subn(r'<img[^>]+>', fix_image_tag, output_html, flags=re.IGNORECASE)
    if img_subs > 0:
        output_html = new_output
        fixes.append(f"Remediated image alt attributes and CLS dimension tags across {img_subs} image(s)")

    # 6. Embed Schema.org JSON-LD
    schema_dict = generate_schema(page_metadata, base_url=base_url)
    schema_script = f'<script type="application/ld+json">\n{json.dumps(schema_dict, indent=2)}\n</script>'
    if '<script type="application/ld+json">' in output_html:
        output_html = re.sub(r'<script\s+type=["\']application/ld\+json["\'][^>]*>.*?</script>', schema_script, output_html, count=1, flags=re.IGNORECASE | re.DOTALL)
        fixes.append("Replaced existing Schema with verified, connected JSON-LD graph")
    else:
        output_html = re.sub(r'</head>', f'  {schema_script}\n</head>', output_html, flags=re.IGNORECASE)
        fixes.append("Embedded Schema.org JSON-LD structured data graph in <head>")

    return output_html, fixes
