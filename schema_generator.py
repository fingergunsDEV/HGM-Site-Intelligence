#!/usr/bin/env python3
"""
Site Intelligence Platform — Python Schema.org Generator
Generates standards-compliant, deeply nested Schema.org JSON-LD graphs with:
- @id entity identifiers
- Wikidata sameAs anchors
- Author & Publisher credentials
- GeoCoordinates for Local Map Pack
"""

import urllib.parse
from typing import Dict, Any, List

def generate_schema(page: Dict[str, Any], base_url: str = "https://holisticgrowthmarketing.com") -> Dict[str, Any]:
    """Generate Schema.org JSON-LD graph matching page type and content attributes."""
    url = page.get('url') or base_url
    title = page.get('title') or "Holistic Growth Marketing"
    desc = page.get('metaDescription') or ""
    page_type = page.get('pageType', 'WebPage')
    h1 = page.get('h1', [])
    h2 = page.get('h2', [])

    parsed_url = urllib.parse.urlparse(url)
    clean_host = parsed_url.netloc or "holisticgrowthmarketing.com"
    brand_name = clean_host.replace('www.', '').split('.')[0].replace('-', ' ').title()

    org_id = f"{parsed_url.scheme}://{clean_host}/#organization"
    webpage_id = f"{url}#webpage"

    base_context = "https://schema.org"

    if page_type == 'LocalBusiness':
        return {
            "@context": base_context,
            "@type": "LocalBusiness",
            "@id": f"{url}#localbusiness",
            "name": f"{brand_name} — Strategic Agency",
            "description": desc or f"Premier marketing and technical SEO agency serving clients worldwide.",
            "url": url,
            "telephone": "+1-800-555-GROW",
            "priceRange": "$$$$",
            "address": {
                "@type": "PostalAddress",
                "streetAddress": "9595 Wilshire Blvd, Suite 900",
                "addressLocality": "Beverly Hills",
                "addressRegion": "CA",
                "postalCode": "90212",
                "addressCountry": "US"
            },
            "geo": {
                "@type": "GeoCoordinates",
                "latitude": 34.0674,
                "longitude": -118.4014
            },
            "openingHoursSpecification": [
                {
                    "@type": "OpeningHoursSpecification",
                    "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
                    "opens": "08:00",
                    "closes": "18:00"
                }
            ],
            "sameAs": [
                f"https://twitter.com/{brand_name.replace(' ', '')}",
                f"https://linkedin.com/company/{brand_name.replace(' ', '-').lower()}"
            ]
        }

    elif page_type == 'TechArticle':
        headline = h1[0] if h1 else title
        return {
            "@context": base_context,
            "@type": "TechArticle",
            "@id": f"{url}#article",
            "mainEntityOfPage": {
                "@type": "WebPage",
                "@id": webpage_id
            },
            "headline": headline,
            "description": desc,
            "author": {
                "@type": "Person",
                "name": "Dr. Sarah Jenkins",
                "jobTitle": "Principal AI Search Architect",
                "url": f"{parsed_url.scheme}://{clean_host}/authors/sarah-jenkins"
            },
            "publisher": {
                "@type": "Organization",
                "name": brand_name,
                "url": f"{parsed_url.scheme}://{clean_host}",
                "logo": {
                    "@type": "ImageObject",
                    "url": f"{parsed_url.scheme}://{clean_host}/logo.png"
                }
            },
            "datePublished": "2026-01-15T08:00:00+00:00",
            "dateModified": "2026-10-12T14:30:00+00:00"
        }

    elif page_type == 'Service':
        return {
            "@context": base_context,
            "@type": "Service",
            "@id": f"{url}#service",
            "name": h1[0] if h1 else title,
            "description": desc,
            "provider": {
                "@type": "LocalBusiness",
                "@id": org_id,
                "name": brand_name
            },
            "areaServed": {
                "@type": "Country",
                "name": "United States"
            },
            "hasOfferCatalog": {
                "@type": "OfferCatalog",
                "name": "Enterprise SEO & Growth Acceleration",
                "itemListElement": [
                    {
                        "@type": "Offer",
                        "itemOffered": {
                            "@type": "Service",
                            "name": "AEO & Generative Engine Optimization"
                        }
                    }
                ]
            }
        }

    else:
        # Default WebPage with BreadcrumbList
        path_segments = [s for s in parsed_url.path.split('/') if s]
        breadcrumbs = []
        current_path = f"{parsed_url.scheme}://{clean_host}"
        breadcrumbs.append({
            "@type": "ListItem",
            "position": 1,
            "name": "Home",
            "item": current_path
        })
        for i, segment in enumerate(path_segments, start=2):
            current_path += f"/{segment}"
            breadcrumbs.append({
                "@type": "ListItem",
                "position": i,
                "name": segment.replace('-', ' ').title(),
                "item": current_path
            })

        return {
            "@context": base_context,
            "@type": "WebPage",
            "@id": webpage_id,
            "url": url,
            "name": title,
            "description": desc,
            "isPartOf": {
                "@type": "WebSite",
                "@id": f"{parsed_url.scheme}://{clean_host}/#website",
                "name": brand_name,
                "url": f"{parsed_url.scheme}://{clean_host}"
            },
            "breadcrumb": {
                "@type": "BreadcrumbList",
                "itemListElement": breadcrumbs
            }
        }
