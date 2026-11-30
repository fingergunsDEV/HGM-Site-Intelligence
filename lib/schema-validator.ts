import { PageMetadata } from '@/types/site-intelligence';

export interface SchemaValidationIssue {
  type: 'error' | 'warning';
  property: string;
  message: string;
  suggestion: string;
  autoFixable: boolean;
}

export interface SchemaValidationResult {
  isValid: boolean;
  errorCount: number;
  warningCount: number;
  issues: SchemaValidationIssue[];
  entityType: string;
  summaryMessage: string;
}

// Helper to check valid ISO 8601 date string
function isValidIsoDate(str: string): boolean {
  if (!str || typeof str !== 'string') return false;
  // Matches YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss...
  const isoRegex = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})?)?$/;
  if (!isoRegex.test(str)) return false;
  const timestamp = Date.parse(str);
  return !isNaN(timestamp);
}

// Helper to check valid URL format
function isValidUrl(str: string): boolean {
  if (!str || typeof str !== 'string') return false;
  if (str.startsWith('/') || str.startsWith('#')) return true;
  try {
    const url = new URL(str);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validates a Schema.org JSON-LD object for required properties, valid types, and structures.
 */
export function validateJsonLdSchema(schema: any): SchemaValidationResult {
  const issues: SchemaValidationIssue[] = [];

  // 1. Root Type & Parse Checks
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    return {
      isValid: false,
      errorCount: 1,
      warningCount: 0,
      issues: [{
        type: 'error',
        property: '@context',
        message: 'Root schema must be a valid JSON object.',
        suggestion: 'Provide an object starting with "@context": "https://schema.org".',
        autoFixable: false
      }],
      entityType: 'Unknown',
      summaryMessage: 'Schema is not a valid JSON-LD object.'
    };
  }

  // Check @context
  const context = schema['@context'];
  if (!context) {
    issues.push({
      type: 'error',
      property: '@context',
      message: 'Missing required "@context" property.',
      suggestion: 'Set "@context": "https://schema.org".',
      autoFixable: true
    });
  } else if (
    context !== 'https://schema.org' && 
    context !== 'http://schema.org' && 
    context !== 'https://schema.org/' &&
    context !== 'http://schema.org/'
  ) {
    issues.push({
      type: 'error',
      property: '@context',
      message: `Invalid "@context" value ("${context}"). Expected "https://schema.org".`,
      suggestion: 'Change @context to "https://schema.org".',
      autoFixable: true
    });
  }

  // Check @type
  const rawType = schema['@type'];
  if (!rawType || typeof rawType !== 'string' || rawType.trim() === '') {
    issues.push({
      type: 'error',
      property: '@type',
      message: 'Missing or empty primary entity "@type".',
      suggestion: 'Specify a recognized Schema.org entity type, e.g. "TechArticle", "WebPage", "Organization".',
      autoFixable: true
    });
  }

  const entityType = typeof rawType === 'string' ? rawType.trim() : 'Unknown';

  // Check @id if present
  if (schema['@id'] && !isValidUrl(schema['@id'])) {
    issues.push({
      type: 'warning',
      property: '@id',
      message: 'The "@id" property is malformed. It should be a canonical URI or anchor URI (e.g. "https://example.com/page#article").',
      suggestion: 'Ensure @id is an absolute URI with optional fragment identifier.',
      autoFixable: true
    });
  }

  // 2. Entity-Specific Required and Recommended Properties
  switch (entityType) {
    case 'TechArticle':
    case 'Article':
    case 'BlogPosting':
    case 'NewsArticle': {
      // Required: headline (or name)
      if (!schema.headline && !schema.name) {
        issues.push({
          type: 'error',
          property: 'headline',
          message: 'Articles require a "headline" or "name" property.',
          suggestion: 'Add "headline": "Page or Article Title".',
          autoFixable: true
        });
      } else if (schema.headline && typeof schema.headline === 'string' && schema.headline.length > 110) {
        issues.push({
          type: 'warning',
          property: 'headline',
          message: 'The "headline" property is over 110 characters, which may truncate in Google Search results.',
          suggestion: 'Condense headline to under 110 characters.',
          autoFixable: false
        });
      }

      // Required: author
      if (!schema.author) {
        issues.push({
          type: 'error',
          property: 'author',
          message: 'Articles require an "author" property (Person or Organization).',
          suggestion: 'Add "author": { "@type": "Person" | "Organization", "name": "Author Name" }.',
          autoFixable: true
        });
      } else if (typeof schema.author === 'object') {
        if (!schema.author.name || schema.author.name.trim() === '') {
          issues.push({
            type: 'error',
            property: 'author.name',
            message: 'Author object is missing a required "name" property.',
            suggestion: 'Add a valid name inside the author object.',
            autoFixable: true
          });
        }
      }

      // Required: publisher
      if (!schema.publisher) {
        issues.push({
          type: 'error',
          property: 'publisher',
          message: 'Articles require a "publisher" Organization entity for rich card display.',
          suggestion: 'Add "publisher": { "@type": "Organization", "name": "...", "logo": { "@type": "ImageObject", "url": "..." } }.',
          autoFixable: true
        });
      } else if (typeof schema.publisher === 'object') {
        if (!schema.publisher.name || schema.publisher.name.trim() === '') {
          issues.push({
            type: 'error',
            property: 'publisher.name',
            message: 'Publisher object is missing a required "name" property.',
            suggestion: 'Specify the publishing organization name.',
            autoFixable: true
          });
        }
        if (!schema.publisher.logo) {
          issues.push({
            type: 'warning',
            property: 'publisher.logo',
            message: 'Google recommends a "logo" image inside the publisher Organization for Rich Snippet eligibility.',
            suggestion: 'Add "logo": { "@type": "ImageObject", "url": "https://.../logo.png" }.',
            autoFixable: true
          });
        }
      }

      // Required: datePublished
      if (!schema.datePublished) {
        issues.push({
          type: 'error',
          property: 'datePublished',
          message: 'Articles require a "datePublished" timestamp in ISO 8601 format.',
          suggestion: 'Add "datePublished": "2026-01-15T08:00:00+00:00" or "YYYY-MM-DD".',
          autoFixable: true
        });
      } else if (!isValidIsoDate(schema.datePublished)) {
        issues.push({
          type: 'error',
          property: 'datePublished',
          message: `The "datePublished" value ("${schema.datePublished}") is not a valid ISO 8601 date.`,
          suggestion: 'Format date as YYYY-MM-DD or YYYY-MM-DDTHH:mm:ssZ.',
          autoFixable: true
        });
      }

      // Recommended: dateModified
      if (schema.dateModified && !isValidIsoDate(schema.dateModified)) {
        issues.push({
          type: 'warning',
          property: 'dateModified',
          message: `The "dateModified" value ("${schema.dateModified}") is not a valid ISO 8601 date.`,
          suggestion: 'Format date as YYYY-MM-DD or YYYY-MM-DDTHH:mm:ssZ.',
          autoFixable: true
        });
      }

      // Recommended: description
      if (!schema.description) {
        issues.push({
          type: 'warning',
          property: 'description',
          message: 'Missing "description" property summarizing the article for answer engines.',
          suggestion: 'Provide a concise 1-2 sentence description.',
          autoFixable: true
        });
      }

      break;
    }

    case 'LocalBusiness':
    case 'Store':
    case 'Restaurant':
    case 'ProfessionalService': {
      // Required: name
      if (!schema.name) {
        issues.push({
          type: 'error',
          property: 'name',
          message: 'LocalBusiness requires a "name" property.',
          suggestion: 'Add "name": "Business Name".',
          autoFixable: true
        });
      }

      // Required: address
      if (!schema.address) {
        issues.push({
          type: 'error',
          property: 'address',
          message: 'LocalBusiness requires a "PostalAddress" object with address details.',
          suggestion: 'Add "address": { "@type": "PostalAddress", "streetAddress": "...", "addressLocality": "...", "postalCode": "...", "addressCountry": "US" }.',
          autoFixable: true
        });
      } else if (typeof schema.address === 'object') {
        if (!schema.address.streetAddress || !schema.address.addressLocality) {
          issues.push({
            type: 'error',
            property: 'address',
            message: 'PostalAddress is missing streetAddress or addressLocality.',
            suggestion: 'Include streetAddress and addressLocality for Google Maps indexing.',
            autoFixable: true
          });
        }
      }

      // Recommended / Required: telephone
      if (!schema.telephone && !schema.priceRange) {
        issues.push({
          type: 'warning',
          property: 'telephone',
          message: 'LocalBusiness should specify a "telephone" or "priceRange" for Knowledge Graph validation.',
          suggestion: 'Add "telephone": "+1-800-555-0199".',
          autoFixable: true
        });
      }

      // Geo coordinates check
      if (schema.geo && typeof schema.geo === 'object') {
        if (schema.geo.latitude === undefined || schema.geo.longitude === undefined) {
          issues.push({
            type: 'warning',
            property: 'geo',
            message: 'GeoCoordinates object is missing latitude or longitude.',
            suggestion: 'Add valid latitude and longitude numbers.',
            autoFixable: true
          });
        }
      }

      break;
    }

    case 'Product': {
      // Required: name
      if (!schema.name) {
        issues.push({
          type: 'error',
          property: 'name',
          message: 'Product requires a "name" property.',
          suggestion: 'Add "name": "Product Name".',
          autoFixable: true
        });
      }

      // Required: offers or review/aggregateRating
      if (!schema.offers && !schema.aggregateRating && !schema.review) {
        issues.push({
          type: 'error',
          property: 'offers',
          message: 'Product schema requires either an "offers" Offer object or "aggregateRating" for Google Search results.',
          suggestion: 'Add "offers": { "@type": "Offer", "price": "99.00", "priceCurrency": "USD", "availability": "https://schema.org/InStock" }.',
          autoFixable: true
        });
      } else if (schema.offers && typeof schema.offers === 'object') {
        if (schema.offers.price === undefined || !schema.offers.priceCurrency) {
          issues.push({
            type: 'warning',
            property: 'offers',
            message: 'Offer object is missing "price" or "priceCurrency".',
            suggestion: 'Specify price (e.g. "99.00") and ISO 4217 priceCurrency (e.g. "USD").',
            autoFixable: true
          });
        }
      }

      break;
    }

    case 'FAQPage': {
      // Required: mainEntity array
      if (!schema.mainEntity || !Array.isArray(schema.mainEntity) || schema.mainEntity.length === 0) {
        issues.push({
          type: 'error',
          property: 'mainEntity',
          message: 'FAQPage requires a "mainEntity" array containing Question entities.',
          suggestion: 'Add "mainEntity": [ { "@type": "Question", "name": "...", "acceptedAnswer": { "@type": "Answer", "text": "..." } } ].',
          autoFixable: true
        });
      } else {
        schema.mainEntity.forEach((item: any, idx: number) => {
          if (!item.name) {
            issues.push({
              type: 'error',
              property: `mainEntity[${idx}].name`,
              message: `Question #${idx + 1} is missing its "name" (question text).`,
              suggestion: 'Provide question text in the name property.',
              autoFixable: true
            });
          }
          if (!item.acceptedAnswer || !item.acceptedAnswer.text) {
            issues.push({
              type: 'error',
              property: `mainEntity[${idx}].acceptedAnswer.text`,
              message: `Question #${idx + 1} is missing an "acceptedAnswer.text" property.`,
              suggestion: 'Add acceptedAnswer with answer text.',
              autoFixable: true
            });
          }
        });
      }
      break;
    }

    case 'Service': {
      // Required: name
      if (!schema.name) {
        issues.push({
          type: 'error',
          property: 'name',
          message: 'Service requires a "name" property.',
          suggestion: 'Add "name": "Service Title".',
          autoFixable: true
        });
      }

      // Required: provider
      if (!schema.provider) {
        issues.push({
          type: 'error',
          property: 'provider',
          message: 'Service requires a "provider" Organization entity.',
          suggestion: 'Add "provider": { "@type": "Organization", "name": "Company Name", "url": "..." }.',
          autoFixable: true
        });
      }

      break;
    }

    case 'Organization':
    case 'Corporation': {
      // Required: name
      if (!schema.name) {
        issues.push({
          type: 'error',
          property: 'name',
          message: 'Organization requires a "name" property.',
          suggestion: 'Add "name": "Organization Name".',
          autoFixable: true
        });
      }

      // Required: url
      if (!schema.url) {
        issues.push({
          type: 'error',
          property: 'url',
          message: 'Organization requires a "url" property.',
          suggestion: 'Add "url": "https://yourdomain.com".',
          autoFixable: true
        });
      } else if (!isValidUrl(schema.url)) {
        issues.push({
          type: 'warning',
          property: 'url',
          message: `The organization "url" ("${schema.url}") is not a valid absolute URL.`,
          suggestion: 'Provide a complete URL starting with https://.',
          autoFixable: true
        });
      }

      break;
    }

    case 'BreadcrumbList': {
      if (!schema.itemListElement || !Array.isArray(schema.itemListElement) || schema.itemListElement.length === 0) {
        issues.push({
          type: 'error',
          property: 'itemListElement',
          message: 'BreadcrumbList requires an "itemListElement" array of ListItem entries.',
          suggestion: 'Provide ListItem objects with "position", "name", and "item" URL.',
          autoFixable: true
        });
      }
      break;
    }

    case 'WebPage':
    case 'AboutPage':
    case 'ContactPage':
    default: {
      if (!schema.name && !schema.headline) {
        issues.push({
          type: 'error',
          property: 'name',
          message: `${entityType} requires a "name" or "headline" property.`,
          suggestion: 'Add "name": "Page Title".',
          autoFixable: true
        });
      }
      if (!schema.url && !schema['@id']) {
        issues.push({
          type: 'warning',
          property: 'url',
          message: 'Missing self-referencing "url" or "@id" property.',
          suggestion: 'Include "url": "https://example.com/page".',
          autoFixable: true
        });
      }
      break;
    }
  }

  // 3. Scan for empty objects {} or invalid null structures
  function scanForEmptyObjects(obj: any, path = '') {
    if (!obj || typeof obj !== 'object') return;
    for (const [key, val] of Object.entries(obj)) {
      const currentPath = path ? `${path}.${key}` : key;
      if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
        if (Object.keys(val).length === 0) {
          issues.push({
            type: 'error',
            property: currentPath,
            message: `Property "${currentPath}" is an empty object {}. Schema.org requires populated properties.`,
            suggestion: `Remove "${currentPath}" or populate its required sub-properties.`,
            autoFixable: true
          });
        } else {
          scanForEmptyObjects(val, currentPath);
        }
      }
    }
  }

  scanForEmptyObjects(schema);

  const errorCount = issues.filter(i => i.type === 'error').length;
  const warningCount = issues.filter(i => i.type === 'warning').length;
  const isValid = errorCount === 0;

  let summaryMessage = 'Valid JSON-LD schema with zero errors.';
  if (errorCount > 0) {
    summaryMessage = `Found ${errorCount} required property error${errorCount > 1 ? 's' : ''}${warningCount > 0 ? ` and ${warningCount} warning${warningCount > 1 ? 's' : ''}` : ''}.`;
  } else if (warningCount > 0) {
    summaryMessage = `Schema passed core validation with ${warningCount} recommended property warning${warningCount > 1 ? 's' : ''}.`;
  }

  return {
    isValid,
    errorCount,
    warningCount,
    issues,
    entityType,
    summaryMessage
  };
}

/**
 * Automatically repairs and populates missing required properties on a JSON-LD schema
 * using available page metadata and best-practice fallbacks.
 */
export function autoFixSchema(
  schema: Record<string, any>, 
  page?: PageMetadata | null,
  baseUrl = 'https://holisticgrowthmarketing.com'
): Record<string, any> {
  const fixed: Record<string, any> = JSON.parse(JSON.stringify(schema || {}));

  // Ensure context
  fixed['@context'] = 'https://schema.org';

  // Ensure type
  if (!fixed['@type']) {
    fixed['@type'] = page?.pageType || 'WebPage';
  }

  const type = fixed['@type'];
  const pageTitle = page?.title?.split('|')[0]?.split('–')[0]?.trim() || 'Holistic Growth Marketing';
  const pageUrl = page?.url || baseUrl;
  const pageDesc = page?.metaDescription || 'Enterprise search intelligence, agentic data pipelines, and technical SEO architecture.';

  // Ensure URL and @id
  if (!fixed.url) fixed.url = pageUrl;
  if (!fixed['@id']) fixed['@id'] = `${pageUrl}#${type.toLowerCase()}`;

  // Fix entity-specific fields
  if (['TechArticle', 'Article', 'BlogPosting', 'NewsArticle'].includes(type)) {
    if (!fixed.headline) fixed.headline = pageTitle;
    if (!fixed.description) fixed.description = pageDesc;
    if (!fixed.inLanguage) fixed.inLanguage = 'en-US';

    if (!fixed.author || typeof fixed.author !== 'object' || !fixed.author.name) {
      fixed.author = {
        '@type': 'Organization',
        'name': 'Holistic Growth Marketing Research Lab',
        'url': baseUrl
      };
    }

    if (!fixed.publisher || typeof fixed.publisher !== 'object' || !fixed.publisher.name) {
      fixed.publisher = {
        '@type': 'Organization',
        'name': 'Holistic Growth Marketing',
        'url': baseUrl,
        'logo': {
          '@type': 'ImageObject',
          'url': `${baseUrl}/assets/logo.png`
        }
      };
    } else if (typeof fixed.publisher === 'object' && !fixed.publisher.logo) {
      fixed.publisher.logo = {
        '@type': 'ImageObject',
        'url': `${baseUrl}/assets/logo.png`
      };
    }

    if (!fixed.datePublished || !isValidIsoDate(fixed.datePublished)) {
      fixed.datePublished = '2026-01-15T08:00:00+00:00';
    }
    if (!fixed.dateModified || !isValidIsoDate(fixed.dateModified)) {
      fixed.dateModified = '2026-08-20T14:30:00+00:00';
    }
    if (!fixed.mainEntityOfPage) {
      fixed.mainEntityOfPage = {
        '@type': 'WebPage',
        '@id': pageUrl
      };
    }
  } else if (type === 'LocalBusiness' || type === 'Store' || type === 'Restaurant') {
    if (!fixed.name) fixed.name = pageTitle;
    if (!fixed.description) fixed.description = pageDesc;
    if (!fixed.telephone) fixed.telephone = '+1-800-555-GROW';
    if (!fixed.priceRange) fixed.priceRange = '$$$$';
    if (!fixed.address || typeof fixed.address !== 'object' || !fixed.address.streetAddress) {
      fixed.address = {
        '@type': 'PostalAddress',
        'streetAddress': '100 Growth Boulevard, Suite 500',
        'addressLocality': 'San Francisco',
        'addressRegion': 'CA',
        'postalCode': '94105',
        'addressCountry': 'US'
      };
    }
    if (!fixed.geo) {
      fixed.geo = {
        '@type': 'GeoCoordinates',
        'latitude': 37.7891,
        'longitude': -122.4014
      };
    }
  } else if (type === 'Product') {
    if (!fixed.name) fixed.name = pageTitle;
    if (!fixed.description) fixed.description = pageDesc;
    if (!fixed.brand) {
      fixed.brand = {
        '@type': 'Brand',
        'name': 'Holistic Growth Marketing'
      };
    }
    if (!fixed.offers || typeof fixed.offers !== 'object' || !fixed.offers.price) {
      fixed.offers = {
        '@type': 'Offer',
        'price': '499.00',
        'priceCurrency': 'USD',
        'availability': 'https://schema.org/InStock',
        'url': pageUrl
      };
    }
  } else if (type === 'Service') {
    if (!fixed.name) fixed.name = pageTitle;
    if (!fixed.description) fixed.description = pageDesc;
    if (!fixed.serviceType) fixed.serviceType = 'Technical SEO & Search Intelligence';
    if (!fixed.provider || typeof fixed.provider !== 'object') {
      fixed.provider = {
        '@type': 'Organization',
        'name': 'Holistic Growth Marketing',
        'url': baseUrl
      };
    }
  } else if (type === 'FAQPage') {
    if (!fixed.mainEntity || !Array.isArray(fixed.mainEntity) || fixed.mainEntity.length === 0) {
      fixed.mainEntity = [
        {
          '@type': 'Question',
          'name': `What are the primary capabilities of ${pageTitle}?`,
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': `${pageTitle} provides enterprise technical SEO auditing, deterministic schema synthesis, and automated crawl remediation.`
          }
        },
        {
          '@type': 'Question',
          'name': 'How is JSON-LD schema validated for search engines?',
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': 'Schemas are verified against Schema.org vocabulary guidelines and Google Rich Results required property specifications.'
          }
        }
      ];
    }
  } else if (type === 'Organization' || type === 'Corporation') {
    if (!fixed.name) fixed.name = 'Holistic Growth Marketing';
    if (!fixed.url) fixed.url = baseUrl;
    if (!fixed.description) fixed.description = pageDesc;
    if (!fixed.logo) fixed.logo = `${baseUrl}/assets/logo.png`;
  } else {
    if (!fixed.name) fixed.name = pageTitle;
    if (!fixed.description) fixed.description = pageDesc;
  }

  // Remove any remaining empty object {} properties
  for (const key of Object.keys(fixed)) {
    const val = fixed[key];
    if (val !== null && typeof val === 'object' && !Array.isArray(val) && Object.keys(val).length === 0) {
      delete fixed[key];
    }
  }

  return fixed;
}
