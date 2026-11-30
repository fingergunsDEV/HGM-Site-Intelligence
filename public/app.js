/**
 * Site Intelligence Platform — Pure Vanilla JS Controller
 * Complete client-side SEO/GEO/Schema engine, SERP Canvas pixel meter,
 * DOMParser HTML auditor, Auto-Fix HTML generator, Time Machine Diff,
 * Stored-ZIP archive encoder, and REST API connector.
 */

'use strict';

const SNAPSHOT_STORAGE_KEY = 'site_intel_html_snapshots_v1';

const PRESETS = {
  holistic: {
    name: 'Holistic Growth Marketing',
    sitemap: 'https://holisticgrowthmarketing.com/sitemap.xml',
    baseUrl: 'https://holisticgrowthmarketing.com'
  },
  jasongibson: {
    name: 'Jason Gibson Dev Portfolio',
    sitemap: 'https://jasongibson.dev/sitemap.xml',
    baseUrl: 'https://jasongibson.dev'
  },
  ecommerce: {
    name: 'E-Commerce Storefront',
    sitemap: 'https://demo-ecommerce.store/sitemap.xml',
    baseUrl: 'https://demo-ecommerce.store'
  },
  local: {
    name: 'Beverly Hills Healthcare',
    sitemap: 'https://beverly-hills-clinic.com/sitemap.xml',
    baseUrl: 'https://beverly-hills-clinic.com'
  }
};

const state = {
  pages: [],
  filteredPages: [],
  currentTab: 'inventory',
  searchTerm: '',
  categoryFilter: 'ALL',
  heatmapMetric: 'comprehensiveScore',
  llmsMode: 'concise',
  pullFormat: 'json',
  codeLang: 'curl',
  stagedTransfer: null,
  fixResults: [],
  selectedFixUrl: '',
  selectedPage: null,
  drawerTab: 'findings',
  isCrawling: false,
  visualizer: null,
  crawlMeta: {
    totalDiscovered: 0,
    percent: 100,
    elapsedSeconds: 0,
    avgResponseTimeMs: null,
    responseTimeMeasured: false,
    suggestions: []
  }
};

const LANG_PREFIX_CLIENT_RE = /^\/(ar|en|fr|es|de|it|pt|ru|zh|ja|ko|tr|nl|pl|sv)(\/|$)/i;
const UTILITY_LEGAL_CLIENT_TOKENS = [
  'privacy', 'terms', 'tos', 'legal', 'cookie', 'cookies', 'accessibility',
  'cancel', 'cancellation', 'refund', 'checkout', 'cart', 'basket', 'login',
  'signin', 'signup', 'register', 'account', 'disclaimer', 'gdpr', 'ccpa', '404'
];

function normalizeCrawlUrlClient(rawUrl, baseUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = baseUrl ? new URL(trimmed, baseUrl) : new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    parsed.hash = '';
    parsed.protocol = parsed.protocol.toLowerCase();
    parsed.hostname = parsed.hostname.toLowerCase();
    let pathname = parsed.pathname.replace(/\/{2,}/g, '/').replace(/\/index\.html?$/i, '/') || '/';
    if (/^\/(ar|en|fr|es|de|it|pt|ru|zh|ja|ko|tr|nl|pl|sv)$/i.test(pathname)) {
      pathname = `${pathname.toLowerCase()}/`;
    }
    parsed.pathname = pathname;
    return parsed.toString();
  } catch {
    return '';
  }
}

function isLanguageOrRootHomeClient(rawUrl) {
  try {
    const u = new URL(normalizeCrawlUrlClient(rawUrl) || rawUrl);
    return u.pathname === '/' || /^\/(ar|en|fr|es|de|it|pt|ru|zh|ja|ko|tr|nl|pl|sv)\/?$/i.test(u.pathname);
  } catch {
    return false;
  }
}

function getDecodedPathnameClient(rawUrl) {
  try {
    const pathname = new URL(rawUrl).pathname;
    try { return decodeURIComponent(pathname).toLowerCase(); } catch { return pathname.toLowerCase(); }
  } catch {
    return String(rawUrl || '').split('?')[0].split('#')[0].toLowerCase();
  }
}

function isUtilityOrLegalPageClient(rawUrl, title = '') {
  const pathname = getDecodedPathnameClient(rawUrl);
  const pathNoLang = pathname.replace(LANG_PREFIX_CLIENT_RE, '/');
  const words = pathNoLang.replace(/\.html?$/i, '').split(/[\/_-]+/).filter(Boolean);
  for (const tok of UTILITY_LEGAL_CLIENT_TOKENS) {
    if (words.includes(tok) || pathNoLang.includes(`/${tok}`)) return true;
  }
  return /\b(privacy policy|terms of service|terms of use|cookie policy|accessibility statement|cancel subscription|refund policy|checkout)\b/i.test(title || '');
}

function detectPageLanguageClient(rawUrl, doc, title = '') {
  if (doc) {
    const htmlLang = doc.documentElement?.getAttribute('lang')?.trim().toLowerCase();
    if (htmlLang) return htmlLang.split('-')[0];
  }
  const pathname = getDecodedPathnameClient(rawUrl);
  const match = pathname.match(LANG_PREFIX_CLIENT_RE);
  if (match && match[1]) return match[1].toLowerCase();
  if (/[\u0600-\u06FF]/.test(title || '')) return 'ar';
  return 'en';
}

function detectPageTypeClient(rawUrl, title = '', h1First = '', doc = null, existingTypes = []) {
  if (isUtilityOrLegalPageClient(rawUrl, title)) return 'WebPage';
  const pathname = getDecodedPathnameClient(rawUrl);
  const pathNoLang = pathname.replace(LANG_PREFIX_CLIENT_RE, '/') || '/';
  if (pathNoLang === '/' || pathNoLang === '/index.html') return 'WebPage';
  if (/(?:^|\/)(about|about-us|who-we-are|our-story|team|company)(?:\/|\.html?|$)/i.test(pathNoLang)) return 'AboutPage';
  if (/(?:^|\/)(contact|contact-us|get-in-touch|support)(?:\/|\.html?|$)/i.test(pathNoLang)) return 'ContactPage';
  if (/(?:^|\/)(faq|faqs|questions)(?:\/|\.html?|$)/i.test(pathNoLang)) return 'FAQPage';
  const ogType = doc ? (doc.querySelector('meta[property="og:type"]')?.getAttribute('content') || '').toLowerCase() : '';
  if (/(?:^|\/)(blog|blogs|post|posts|article|articles|news|guide|guides|insights|resources)(?:\/|-|\.html?|$)/i.test(pathNoLang) || ogType === 'article') return 'TechArticle';
  if (/(?:^|\/)(product|products|pricing|plans|shop|store)(?:\/|\.html?|$)/i.test(pathNoLang)) return 'Product';
  if (/(?:^|\/)(location|locations|office|offices|branch|clinic|beverly-hills|los-angeles|find-us)(?:\/|-|\.html?|$)/i.test(pathNoLang)) return 'LocalBusiness';
  const typeSet = new Set((existingTypes || []).map((t) => String(t).toLowerCase()));
  if (typeSet.has('techarticle') || typeSet.has('article') || typeSet.has('blogposting')) return 'TechArticle';
  if (typeSet.has('localbusiness')) return 'LocalBusiness';
  if (typeSet.has('aboutpage')) return 'AboutPage';
  if (typeSet.has('contactpage')) return 'ContactPage';
  if (typeSet.has('faqpage')) return 'FAQPage';
  if (typeSet.has('product')) return 'Product';
  if (typeSet.has('service')) return 'Service';
  if (/(?:^|\/)(service|services|solution|solutions|consulting|agency|audit|optimization)(?:\/|-|\.html?|$)/i.test(pathNoLang)) return 'Service';
  if (/\b(services?|solutions|packages)\b/i.test(`${title} ${h1First}`) && !/\b(about|privacy|terms|cookie|cancel|accessibility)\b/i.test(title)) return 'Service';
  return 'WebPage';
}

function isLocalSeoTargetClient(rawUrl, pageType, title = '') {
  if (isUtilityOrLegalPageClient(rawUrl, title)) return false;
  if (pageType === 'LocalBusiness' || pageType === 'ContactPage') return true;
  const pathNoLang = getDecodedPathnameClient(rawUrl).replace(LANG_PREFIX_CLIENT_RE, '/') || '/';
  return /(?:^|\/)(contact|contact-us|location|locations|office|offices|branch|clinic|beverly-hills|los-angeles|find-us)(?:\/|-|\.html?|$)/i.test(pathNoLang);
}

function extractAllJsonLdClient(doc) {
  const scripts = Array.from(doc.querySelectorAll('script[type="application/ld+json"]'));
  const parsed = [];
  const types = new Set();
  const collectTypes = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(collectTypes); return; }
    if (typeof node['@type'] === 'string') types.add(node['@type']);
    else if (Array.isArray(node['@type'])) node['@type'].forEach((t) => typeof t === 'string' && types.add(t));
    if (Array.isArray(node['@graph'])) node['@graph'].forEach(collectTypes);
  };
  scripts.forEach((s) => {
    try {
      const obj = JSON.parse((s.textContent || '').trim());
      if (obj && typeof obj === 'object') {
        parsed.push(obj);
        collectTypes(obj);
      }
    } catch {}
  });
  if (parsed.length === 0) return { schemaJson: {}, hasExistingSchema: false, schemaTypes: [] };
  if (parsed.length === 1) return { schemaJson: parsed[0], hasExistingSchema: types.size > 0 || Array.isArray(parsed[0]['@graph']), schemaTypes: Array.from(types) };
  const graph = [];
  parsed.forEach((obj) => {
    if (Array.isArray(obj['@graph'])) graph.push(...obj['@graph']);
    else {
      const copy = { ...obj };
      delete copy['@context'];
      graph.push(copy);
    }
  });
  return { schemaJson: { '@context': 'https://schema.org', '@graph': graph }, hasExistingSchema: true, schemaTypes: Array.from(types) };
}

function auditImagesSeparatingChromeClient(doc, pageUrl) {
  const seenContent = new Set();
  const seenContentMissing = new Set();
  const seenChrome = new Set();
  const seenChromeMissing = new Set();
  Array.from(doc.querySelectorAll('img')).forEach((img, idx) => {
    if (img.getAttribute('aria-hidden') === 'true' || img.getAttribute('role') === 'presentation') return;
    if (img.getAttribute('width') === '1' && img.getAttribute('height') === '1') return;
    const rawSrc = img.getAttribute('src') || `inline-${idx}`;
    let key = rawSrc;
    try { key = new URL(rawSrc, pageUrl).toString(); } catch {}
    const missing = !img.getAttribute('alt') || !img.getAttribute('alt').trim();
    const inChrome = Boolean(img.closest('header, nav, footer'));
    if (inChrome) {
      seenChrome.add(key);
      if (missing) seenChromeMissing.add(key);
    } else {
      seenContent.add(key);
      if (missing) seenContentMissing.add(key);
    }
  });
  return {
    totalImages: seenContent.size + seenChrome.size,
    imagesWithoutAlt: seenContentMissing.size + seenChromeMissing.size,
    contentTotalImages: seenContent.size,
    contentImagesWithoutAlt: seenContentMissing.size,
    templateChromeImagesWithoutAlt: seenChromeMissing.size
  };
}

// Reusable Canvas 2D Context for exact SERP pixel-width measurement
let measureCanvasCtx = null;

function measurePixelWidth(text, font) {
  if (!measureCanvasCtx) {
    const c = document.createElement('canvas');
    measureCanvasCtx = c.getContext('2d');
  }
  if (!measureCanvasCtx) return (text || '').length * 9;
  measureCanvasCtx.font = font;
  return Math.round(measureCanvasCtx.measureText(text || '').width);
}

// Initialization
document.addEventListener('DOMContentLoaded', () => {
  initUI();
  initVisualizer();
  loadPresetSample('holistic');
  refreshStagedTransfers();
  renderHtmlLicenseState();
});

function initUI() {
  // Primary Navigation Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      switchTab(tab);
    });
  });

  // Preset Switcher
  const presetSelect = document.getElementById('presetSelect');
  if (presetSelect) {
    presetSelect.addEventListener('change', (e) => {
      const key = e.target.value;
      const preset = PRESETS[key];
      if (!preset) return;
      const sitemapInput = document.getElementById('sitemapInput');
      const ciTargetInput = document.getElementById('ciTargetInput');
      if (sitemapInput) sitemapInput.value = preset.sitemap;
      if (ciTargetInput) ciTargetInput.value = preset.sitemap;
      loadPresetSample(key);
    });
  }

  // Primary Controls
  bindClick('oneButtonFixAllBtn', handleOneButtonFixAll);
  bindClick('insightsFixAllBtn', handleOneButtonFixAll);
  bindClick('insightsDownloadCleanZipBtn', () => {
    if (!state.fixResults.length) runBatchAutoFix();
    handleDownloadFixedHtmlZip();
  });
  bindClick('drawerFixPageBtn', () => {
    if (!state.selectedPage) return;
    autoFixPageByUrl(state.selectedPage.url);
    const updated = state.pages.find((p) => p.url === state.selectedPage.url);
    if (updated) openAuditDrawer(updated);
  });
  bindClick('startCrawlBtn', handleStartCrawl);
  bindClick('exportCsvBtn', handleExportCsv);
  bindClick('downloadAuditZipBtn', handleDownloadAuditZip);
  bindClick('fixAllHeaderBtn', handleOneButtonFixAll);
  bindClick('downloadProjectZipBtn', handleDownloadProjectZip);
  bindClick('downloadProjectZipBtn2', handleDownloadProjectZip);

  // Table Filters
  const tableSearchInput = document.getElementById('tableSearchInput');
  if (tableSearchInput) {
    tableSearchInput.addEventListener('input', (e) => {
      state.searchTerm = e.target.value.toLowerCase();
      applyFilters();
    });
  }

  const issueFilterSelect = document.getElementById('issueFilterSelect');
  if (issueFilterSelect) {
    issueFilterSelect.addEventListener('change', (e) => {
      state.categoryFilter = e.target.value;
      applyFilters();
    });
  }

  // Heatmap Metric Switch
  const heatmapMetricSelect = document.getElementById('heatmapMetricSelect');
  if (heatmapMetricSelect) {
    heatmapMetricSelect.addEventListener('change', (e) => {
      state.heatmapMetric = e.target.value;
      renderHeatmap();
    });
  }

  // Link Graph Reset
  bindClick('resetGraphLayoutBtn', () => {
    if (state.visualizer) state.visualizer.resetLayout();
  });

  // Auto-Fix Studio
  bindClick('runFixEngineBtn', runBatchAutoFix);
  bindClick('downloadFixedZipBtn', handleDownloadFixedHtmlZip);
  bindClick('downloadSingleFixedHtmlBtn', handleDownloadSingleFixedHtml);

  // GEO & llms.txt + Robots + Time Machine
  document.querySelectorAll('[data-llms-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-llms-mode]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.llmsMode = btn.dataset.llmsMode;
      renderGeoAndDiff();
    });
  });

  bindClick('copyLlmsBtn', () => {
    const content = getActiveLlmsText();
    copyToClipboard(content, 'llms.txt copied to clipboard.');
  });
  bindClick('downloadLlmsBtn', () => {
    const filename = state.llmsMode === 'concise' ? 'llms.txt' : 'llms-full.txt';
    downloadTextFile(filename, getActiveLlmsText(), 'text/plain;charset=utf-8');
  });
  bindClick('checkRobotsBtn', handleCheckLiveRobots);
  bindClick('saveSnapshotBtn', handleSaveSnapshot);

  const diffBaselineSelect = document.getElementById('diffBaselineSelect');
  const diffTargetSelect = document.getElementById('diffTargetSelect');
  if (diffBaselineSelect) diffBaselineSelect.addEventListener('change', renderDiffComparison);
  if (diffTargetSelect) diffTargetSelect.addEventListener('change', renderDiffComparison);

  // Data Transfer Hub
  bindClick('transferExportJsonBtn', handleExportJson);
  bindClick('transferExportCsvBtn', handleExportCsv);
  bindClick('transferExportLlmsBtn', () => {
    downloadTextFile('llms.txt', buildLlmsTxt(state.pages, getActiveBaseUrl()), 'text/plain;charset=utf-8');
  });
  bindClick('transferExportZipBtn', handleDownloadAuditZip);
  bindClick('stageTransferBtn', handleStageTransfer);
  bindClick('copySecretBtn', () => {
    if (state.stagedTransfer?.accessSecret) {
      copyToClipboard(state.stagedTransfer.accessSecret, 'Access secret copied to clipboard.');
    }
  });
  bindClick('copySnippetBtn', () => {
    const code = document.getElementById('transferSnippetCode')?.textContent || '';
    copyToClipboard(code, 'API snippet copied to clipboard.');
  });
  bindClick('testPullBtn', handleTestLivePull);
  bindClick('refreshTransfersBtn', refreshStagedTransfers);

  document.querySelectorAll('[data-pull-fmt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-pull-fmt]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.pullFormat = btn.dataset.pullFmt;
      renderTransferSnippet();
    });
  });

  document.querySelectorAll('[data-code-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-code-lang]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.codeLang = btn.dataset.codeLang;
      renderTransferSnippet();
    });
  });

  const webhookForm = document.getElementById('webhookPushForm');
  if (webhookForm) webhookForm.addEventListener('submit', handleWebhookPush);

  // CI/CD Gate & Site JSON-LD
  const ciGateForm = document.getElementById('ciGateForm');
  if (ciGateForm) ciGateForm.addEventListener('submit', handleRunCiGate);

  bindClick('copyGraphJsonBtn', () => {
    const json = document.getElementById('siteGraphJsonOutput')?.textContent || '';
    copyToClipboard(json, 'Site-wide @graph JSON-LD copied.');
  });
  bindClick('downloadGraphJsonBtn', () => {
    const json = document.getElementById('siteGraphJsonOutput')?.textContent || '{}';
    downloadTextFile('site-graph.jsonld', json, 'application/ld+json;charset=utf-8');
  });

  // Console & Local HTML Paste Audit
  bindClick('clearConsoleBtn', () => {
    const consoleEl = document.getElementById('terminalConsole');
    if (consoleEl) consoleEl.innerHTML = '';
    logTerminal('[SYSTEM] Console cleared.', 'info');
  });

  bindClick('openHtmlAuditModalBtn', () => openModal('localHtmlModal'));
  bindClick('runLocalHtmlAuditBtn', handleRunLocalHtmlAudit);

  const fileInput = document.getElementById('localHtmlFileInput');
  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const contentInput = document.getElementById('localHtmlContentInput');
        if (contentInput) contentInput.value = String(reader.result || '');
      };
      reader.readAsText(file);
    });
  }

  // Modal Close & Drawer Tabs
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', closeAllModals);
  });

  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeAllModals();
    });
  });

  document.querySelectorAll('.drawer-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.drawer-tab').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      switchDrawerTab(btn.dataset.drawerTab);
    });
  });

  bindClick('drawerFixPageBtn', () => {
    if (state.selectedPage) {
      autoFixPageByUrl(state.selectedPage.url);
      openAuditDrawer(state.selectedPage);
    }
  });
  bindClick('copyDrawerSchemaBtn', () => {
    const txt = document.getElementById('drawerSchemaOutput')?.textContent || '';
    copyToClipboard(txt, 'Page JSON-LD schema copied.');
  });
  bindClick('copyDrawerHtmlBtn', () => {
    const txt = document.getElementById('drawerFixedHtmlOutput')?.textContent || '';
    copyToClipboard(txt, 'Clean repaired HTML copied.');
  });
  bindClick('downloadDrawerHtmlBtn', () => {
    if (!state.selectedPage) return;
    const html = document.getElementById('drawerFixedHtmlOutput')?.textContent || '';
    downloadTextFile(slugFilename(state.selectedPage.url), html, 'text/html;charset=utf-8');
  });

  const serpTitleInput = document.getElementById('serpTitleInput');
  const serpDescInput = document.getElementById('serpDescInput');
  if (serpTitleInput) serpTitleInput.addEventListener('input', updateSerpSandbox);
  if (serpDescInput) serpDescInput.addEventListener('input', updateSerpSandbox);

  // Executive Dossier, Competitor Compare & 1-Year Single-Seat License
  bindClick('downloadExecDossierBtn', () => handleExportExecutiveDossier(false));
  bindClick('printExecDossierBtn', () => handleExportExecutiveDossier(true));
  bindClick('htmlDownloadCertBtn', handleDownloadHtmlLicenseCert);

  const extraSeatsInput = document.getElementById('htmlExtraSeatsInput');
  if (extraSeatsInput) {
    extraSeatsInput.addEventListener('input', () => {
      const extra = Math.max(0, Math.min(50, Number(extraSeatsInput.value || 0)));
      const total = 240 + extra * 90;
      setText('htmlFoldedTotalPreview', `$${total}/yr (${1 + extra} seat${1 + extra === 1 ? '' : 's'})`);
    });
  }

  const seatFoldForm = document.getElementById('htmlSeatFoldForm');
  if (seatFoldForm) seatFoldForm.addEventListener('submit', handleHtmlSeatFoldSubmit);

  const compareForm = document.getElementById('htmlCompareForm');
  if (compareForm) compareForm.addEventListener('submit', handleRunHtmlCompare);
}

function bindClick(id, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', handler);
}

function initVisualizer() {
  if (window.LinkGraphVisualizer) {
    state.visualizer = new window.LinkGraphVisualizer('linkGraphCanvas');
    state.visualizer.onSelectNode = (node) => {
      const page = state.pages.find((p) => p.url === node.url);
      if (page) openAuditDrawer(page);
    };
  }
}

function switchTab(tab) {
  state.currentTab = tab;
  document.querySelectorAll('.view-panel').forEach((panel) => {
    panel.hidden = panel.id !== `panel-${tab}`;
  });

  if (tab === 'graph' && state.visualizer) {
    requestAnimationFrame(() => {
      state.visualizer.initCanvasSize();
      state.visualizer.setData(state.pages);
      renderGraphStats();
    });
  } else if (tab === 'heatmap') {
    renderHeatmap();
  } else if (tab === 'geo-diff') {
    renderGeoAndDiff();
  } else if (tab === 'cicd') {
    renderSiteGraphJson();
  } else if (tab === 'transfer') {
    refreshStagedTransfers();
  }
}

function getActiveBaseUrl() {
  const raw = document.getElementById('sitemapInput')?.value?.trim() || 'https://holisticgrowthmarketing.com';
  try {
    return new URL(raw).origin;
  } catch {
    return 'https://holisticgrowthmarketing.com';
  }
}

function loadPresetSample(presetKey) {
  const preset = PRESETS[presetKey] || PRESETS.holistic;
  const base = preset.baseUrl;

  const samplePages = [
    {
      url: `${base}/`,
      title: `${preset.name} — Enterprise Search & Schema Architecture`,
      metaDescription: `Production platform for ${preset.name}: automated technical SEO auditing, Schema.org JSON-LD synthesis, and generative AI search readiness.`,
      canonicalUrl: `${base}/`,
      h1: [preset.name],
      h2: ['Core Capabilities', 'Entity Graph Optimization'],
      statusCode: 200,
      loadTimeMs: 138,
      wordCount: 1420,
      pageType: 'WebPage',
      inlinksCount: 14,
      outlinksCount: 18,
      extractedLinks: [`${base}/services`, `${base}/blog/geo-blueprint`, `${base}/contact`],
      imagesWithoutAlt: 0,
      totalImages: 4,
      rawHtml: `<!DOCTYPE html><html lang="en"><head><title>${preset.name}</title><meta name="description" content="Production platform for ${preset.name}."><link rel="canonical" href="${base}/"></head><body><h1>${preset.name}</h1><p>Enterprise architecture and technical growth operations.</p><img src="/hero.jpg" alt="${preset.name} architecture overview"></body></html>`
    },
    {
      url: `${base}/services`,
      title: 'Services | Search Intelligence',
      metaDescription: 'Comprehensive technical auditing, structured data graph repair, and multi-channel authority workflows.',
      canonicalUrl: '',
      h1: ['Strategic Services', 'Optimization Suite'],
      h2: ['Schema Engineering'],
      statusCode: 200,
      loadTimeMs: 174,
      wordCount: 1850,
      pageType: 'Service',
      inlinksCount: 9,
      outlinksCount: 12,
      extractedLinks: [`${base}/`, `${base}/contact`],
      imagesWithoutAlt: 2,
      totalImages: 4,
      rawHtml: `<!DOCTYPE html><html><head><title>Services | Search Intelligence</title></head><body><h1>Strategic Services</h1><h1>Optimization Suite</h1><p>Technical auditing and structured data graph repair.</p><img src="/diagram.png"><img src="/workflow.png"></body></html>`
    },
    {
      url: `${base}/blog/geo-blueprint`,
      title: 'Generative Engine Optimization (GEO) & AI Search Blueprint 2026',
      metaDescription: 'Practical heuristics for maximizing citation probability across AI Overviews, ChatGPT Search, and Perplexity answer engines.',
      canonicalUrl: `${base}/blog/geo-blueprint`,
      h1: ['The Definitive GEO Blueprint'],
      h2: ['Information Gain Theory', 'Frequently Asked Questions'],
      statusCode: 200,
      loadTimeMs: 192,
      wordCount: 2450,
      pageType: 'TechArticle',
      inlinksCount: 6,
      outlinksCount: 14,
      extractedLinks: [`${base}/`, `${base}/services`],
      imagesWithoutAlt: 0,
      totalImages: 5,
      rawHtml: `<!DOCTYPE html><html lang="en"><head><title>Generative Engine Optimization (GEO) Blueprint 2026</title><meta name="description" content="Practical heuristics for maximizing citation probability across AI Overviews, ChatGPT Search, and Perplexity answer engines."><link rel="canonical" href="${base}/blog/geo-blueprint"></head><body><h1>The Definitive GEO Blueprint</h1><h2>Frequently Asked Questions</h2><p>How does llms.txt guide retrieval agents? By indexing high-signal canonical URLs.</p></body></html>`
    },
    {
      url: `${base}/contact`,
      title: `Contact ${preset.name}`,
      metaDescription: '',
      canonicalUrl: `${base}/contact`,
      h1: ['Connect With Our Team'],
      h2: ['Office Location'],
      statusCode: 200,
      loadTimeMs: 128,
      wordCount: 410,
      pageType: 'LocalBusiness',
      inlinksCount: 11,
      outlinksCount: 6,
      extractedLinks: [`${base}/`],
      imagesWithoutAlt: 1,
      totalImages: 2,
      rawHtml: `<!DOCTYPE html><html><head><title>Contact ${preset.name}</title><link rel="canonical" href="${base}/contact"></head><body><h1>Connect With Our Team</h1><p>Schedule a technical audit review.</p><img src="/office.jpg"></body></html>`
    }
  ];

  const evaluated = samplePages.map((p) => evaluatePageMetrics(p, base));
  setPageData(evaluated);
}

function evaluatePageMetrics(page, baseUrl) {
  const issues = [];
  const titleLen = (page.title || '').length;
  const descLen = (page.metaDescription || '').length;
  const h1Count = (page.h1 || []).length;

  if (!page.title || titleLen === 0) {
    issues.push({
      id: `title-missing-${page.url}`,
      type: 'critical',
      category: 'SEO',
      code: 'MISSING_TITLE',
      message: 'Document is missing a <title> tag.',
      recommendation: 'Add a unique 35–60 character <title> summarizing primary search intent.'
    });
  } else if (titleLen < 30 || titleLen > 65) {
    issues.push({
      id: `title-len-${page.url}`,
      type: 'warning',
      category: 'SEO',
      code: titleLen < 30 ? 'SHORT_TITLE' : 'LONG_TITLE',
      message: `Title length is ${titleLen} chars (recommended 30–60 chars, <=580px).`,
      recommendation: 'Tune title width to fit cleanly within 580px Google desktop SERP truncation limits.'
    });
  }

  if (!page.metaDescription || descLen === 0) {
    issues.push({
      id: `desc-missing-${page.url}`,
      type: 'critical',
      category: 'SEO',
      code: 'MISSING_META_DESC',
      message: 'Missing <meta name="description"> tag.',
      recommendation: 'Synthesize a compelling 110–155 character summary for higher SERP CTR.'
    });
  }

  if (!page.canonicalUrl) {
    issues.push({
      id: `canon-missing-${page.url}`,
      type: 'critical',
      category: 'SEO',
      code: 'MISSING_CANONICAL',
      message: 'Missing <link rel="canonical"> directive.',
      recommendation: `Add <link rel="canonical" href="${page.url}"> to prevent duplicate URL indexing.`
    });
  }

  if (h1Count === 0) {
    issues.push({
      id: `h1-none-${page.url}`,
      type: 'critical',
      category: 'SEO',
      code: 'MISSING_H1',
      message: 'No <h1> heading element found.',
      recommendation: 'Include one descriptive <h1> matching the primary topic of the page.'
    });
  } else if (h1Count > 1) {
    issues.push({
      id: `h1-multi-${page.url}`,
      type: 'warning',
      category: 'SEO',
      code: 'MULTIPLE_H1',
      message: `Detected ${h1Count} <h1> elements; single <h1> recommended.`,
      recommendation: 'Demote secondary <h1> tags to <h2> to preserve clear semantic outline.'
    });
  }

  const contentMissingAlt = page.contentImagesWithoutAlt ?? page.imagesWithoutAlt ?? 0;
  if (contentMissingAlt > 0) {
    issues.push({
      id: `alt-missing-${page.url}`,
      type: 'warning',
      category: 'Accessibility',
      code: 'MISSING_IMG_ALT',
      message: `${contentMissingAlt} content image(s) lack descriptive alt attributes.`,
      recommendation: 'Populate descriptive alt attributes on all meaningful content images.'
    });
  }

  const hasExistingSchema = page.hasExistingSchema !== undefined
    ? page.hasExistingSchema
    : Boolean(page.schemaJson && (page.schemaJson['@type'] || Array.isArray(page.schemaJson['@graph'])));
  const schemaJson = (page.schemaJson && Object.keys(page.schemaJson).length > 0)
    ? page.schemaJson
    : generateSchemaForPage(page, baseUrl);
  const seoPenalty = issues.filter((i) => i.category === 'SEO').reduce((s, i) => s + (i.type === 'critical' ? 14 : 6), 0);
  const accPenalty = contentMissingAlt * 5;

  const seoScore = page.seoScore ?? Math.max(35, 100 - seoPenalty);
  const schemaScore = page.schemaScore ?? (hasExistingSchema ? 95 : 45);
  const aeoScore = page.aeoScore ?? Math.min(99, 68 + (page.wordCount >= 1000 ? 18 : 6) + ((page.h2 || []).length > 0 ? 6 : 0));
  const localEligible = isLocalSeoTargetClient(page.url, page.pageType, page.title);
  const localMapPackScore = page.localMapPackScore !== undefined
    ? page.localMapPackScore
    : (localEligible ? 65 : undefined);
  const comprehensiveScore = page.comprehensiveScore ?? Math.max(25, Math.round(seoScore * 0.4 + schemaScore * 0.3 + aeoScore * 0.3 - accPenalty * 0.4));

  const grade =
    comprehensiveScore >= 95 ? 'A+' :
    comprehensiveScore >= 90 ? 'A' :
    comprehensiveScore >= 80 ? 'B' :
    comprehensiveScore >= 70 ? 'C' : 'D';

  return {
    ...page,
    issues: page.issues ?? issues,
    schemaJson,
    hasExistingSchema,
    schemaValid: Boolean(schemaJson && (schemaJson['@type'] || Array.isArray(schemaJson['@graph']))),
    seoScore,
    schemaScore,
    aeoScore,
    localMapPackScore,
    comprehensiveScore,
    scoreGrade: page.scoreGrade || grade
  };
}

function generateSchemaForPage(page, baseUrl) {
  const url = normalizeCrawlUrlClient(page.url, baseUrl) || page.url || baseUrl;
  let origin = baseUrl;
  let siteName = 'Website';
  try {
    const u = new URL(url);
    origin = u.origin;
    siteName = u.hostname.replace(/^www\./, '');
  } catch {}
  const title = (page.title || 'Untitled Page').trim();
  const desc = (page.metaDescription || '').trim();
  const type = page.pageType || 'WebPage';
  const lang = page.language || detectPageLanguageClient(url, null, title);

  const orgNode = {
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: siteName,
    url: `${origin}/`
  };
  const webSiteNode = {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    url: `${origin}/`,
    name: siteName,
    inLanguage: lang,
    publisher: { '@id': `${origin}/#organization` }
  };

  let primaryNode;
  if (type === 'TechArticle') {
    primaryNode = {
      '@type': 'TechArticle',
      '@id': `${url}#article`,
      headline: (page.h1 && page.h1[0]) || title,
      ...(desc ? { description: desc } : {}),
      url,
      inLanguage: lang,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      publisher: { '@id': `${origin}/#organization` },
      ...(page.wordCount ? { wordCount: page.wordCount } : {})
    };
  } else if (type === 'Service') {
    primaryNode = {
      '@type': 'Service',
      '@id': `${url}#service`,
      name: (page.h1 && page.h1[0]) || title,
      ...(desc ? { description: desc } : {}),
      url,
      serviceType: (page.h1 && page.h1[0]) || title.split('|')[0].trim() || 'Service',
      provider: { '@id': `${origin}/#organization` }
    };
  } else {
    primaryNode = {
      '@type': type,
      '@id': `${url}#${type.toLowerCase()}`,
      name: title,
      ...(desc ? { description: desc } : {}),
      url,
      inLanguage: lang,
      isPartOf: { '@id': `${origin}/#website` }
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [orgNode, webSiteNode, primaryNode]
  };
}

function setPageData(pages) {
  const baseUrl = getActiveBaseUrl();
  state.pages = (pages || []).map((p) => evaluatePageMetrics(p, baseUrl));
  applyFilters();
  updateDashboardMetrics();
  if (state.visualizer) state.visualizer.setData(state.pages);
  if (state.currentTab === 'heatmap') renderHeatmap();
  if (state.currentTab === 'geo-diff') renderGeoAndDiff();
  if (state.currentTab === 'cicd') renderSiteGraphJson();
}

function updateDashboardMetrics() {
  if (!state.pages.length) return;
  const n = state.pages.length;
  const avg = (key) => Math.round(state.pages.reduce((sum, p) => sum + (p[key] || 0), 0) / n);

  const avgHealth = avg('comprehensiveScore');
  const avgSeo = avg('seoScore');
  const avgSchema = avg('schemaScore');
  const avgAeo = avg('aeoScore');
  const localPages = state.pages.filter((p) => typeof p.localMapPackScore === 'number');
  const avgLocal = localPages.length
    ? Math.round(localPages.reduce((sum, p) => sum + p.localMapPackScore, 0) / localPages.length)
    : null;
  const totalIssues = state.pages.reduce((sum, p) => sum + (p.issues?.length || 0), 0);

  setText('metricHealthScore', `${avgHealth}%`);
  setWidth('metricHealthTrack', `${avgHealth}%`);
  setText('metricSeoScore', `${avgSeo}%`);
  setWidth('metricSeoTrack', `${avgSeo}%`);
  setText('metricSchemaScore', `${avgSchema}%`);
  setWidth('metricSchemaTrack', `${avgSchema}%`);
  setText('metricAeoScore', `${avgAeo}%`);
  setWidth('metricAeoTrack', `${avgAeo}%`);
  setText('metricLocalScore', avgLocal !== null ? `${avgLocal}%` : 'N/A');
  setWidth('metricLocalTrack', avgLocal !== null ? `${avgLocal}%` : '0%');

  const totalDiscovered = Math.max(n, state.crawlMeta?.totalDiscovered || n);
  const coveragePct = totalDiscovered > 0 ? ((n / totalDiscovered) * 100).toFixed(1) : '100';
  setText('totalPagesBadge', totalDiscovered > n ? `${n}/${totalDiscovered} (${coveragePct}%)` : `${n} URL${n === 1 ? '' : 's'}`);
  setText('totalIssuesCount', `${totalIssues} defect${totalIssues === 1 ? '' : 's'} detected`);
  renderReportingInsights();
}

function renderReportingInsights() {
  const listEl = document.getElementById('insightsCategoryList');
  const advEl = document.getElementById('insightsAdvisoryPanel');
  const subEl = document.getElementById('insightsSummarySubtitle');
  if (!listEl || !advEl) return;

  const pages = state.pages || [];
  const total = pages.length;
  if (!total) {
    listEl.innerHTML = '<div style="padding:1rem;color:var(--text-secondary);font-size:0.8125rem;">Run Crawl or Fix All to populate category insights.</div>';
    advEl.innerHTML = '<div class="advisory-heading">Structural Advisories</div><div style="font-size:0.75rem;color:var(--text-secondary);">No crawl loaded yet.</div>';
    return;
  }

  let seoDef = 0;
  let schemaDef = 0;
  let headingDef = 0;
  let imageDef = 0;
  let aeoDef = 0;
  let orphanCount = 0;
  let thinCount = 0;
  let errorStatusCount = 0;

  pages.forEach((p) => {
    const issues = p.issues || [];
    if (issues.some((i) => i.category === 'SEO') || !p.title || !p.metaDescription || !p.canonicalUrl) seoDef++;
    if (issues.some((i) => i.category === 'Schema') || !p.schemaValid) schemaDef++;
    if (!p.h1 || p.h1.length !== 1 || issues.some((i) => (i.code || '').includes('H1'))) headingDef++;
    if ((p.imagesWithoutAlt || 0) > 0 || issues.some((i) => i.category === 'Accessibility')) imageDef++;
    if (issues.some((i) => i.category === 'AEO/GEO') || (p.aeoScore || 0) < 75) aeoDef++;
    if ((p.inlinksCount || 0) === 0) orphanCount++;
    if ((p.wordCount || 0) > 0 && (p.wordCount || 0) < 250) thinCount++;
    if ((p.statusCode || 200) >= 400) errorStatusCount++;
  });

  const fixedCount = state.fixResults.reduce((acc, r) => acc + (r.appliedFixes?.length || 0), 0);
  if (subEl) {
    subEl.textContent = fixedCount > 0
      ? `Applied ${fixedCount} automated HTML, Schema & Accessibility repairs across ${total} pages.`
      : `Live diagnostic breakdown across ${total} audited URLs — click Fix All Issues Now to remediate automatically.`;
  }

  const rows = [
    { label: 'Technical Metadata & Canonicals', desc: 'Title tags, meta descriptions, canonical links, OpenGraph, viewport', count: seoDef },
    { label: 'Schema.org @graph Synthesis', desc: 'Linked Organization, WebSite, WebPage & BreadcrumbList JSON-LD', count: schemaDef },
    { label: 'Heading Hierarchy & Locale', desc: 'Single-H1 enforcement, empty heading removal, lang & RTL attributes', count: headingDef },
    { label: 'Media & Image Accessibility', desc: 'Content image ALT injection separated from template chrome', count: imageDef },
    { label: 'AI Search & Snippet Directives', desc: 'max-snippet:-1, max-image-preview:large & AEO readiness', count: aeoDef }
  ];

  listEl.innerHTML = rows.map((r) => {
    const passPct = Math.round(((total - r.count) / total) * 100);
    const fillCls = passPct >= 85 ? 'fill-green' : passPct >= 60 ? 'fill-amber' : 'fill-red';
    return `
      <div class="insight-row">
        <div>
          <div class="insight-title">${escapeHtml(r.label)}</div>
          <div class="insight-desc">${escapeHtml(r.desc)}</div>
        </div>
        <div class="insight-metrics">
          <span class="insight-count ${r.count === 0 ? 'score-text-green' : 'score-text-amber'}">${r.count === 0 ? '0 defects' : `${r.count} page${r.count === 1 ? '' : 's'}`}</span>
          <div class="insight-bar-wrap">
            <div class="progress-track" style="flex:1;"><div class="progress-fill ${fillCls}" style="width:${passPct}%;"></div></div>
            <span class="insight-count">${passPct}%</span>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const advisories = [];
  if (errorStatusCount > 0) advisories.push({ label: 'Origin 4xx/5xx Responses', count: errorStatusCount, desc: 'Fix HTTP status or add server redirects.' });
  if (orphanCount > 0) advisories.push({ label: 'Orphan URLs (0 Inlinks)', count: orphanCount, desc: 'Add internal links from navigation or hub pages.' });
  if (thinCount > 0) advisories.push({ label: 'Thin Content (<250 words)', count: thinCount, desc: 'Expand editorial body copy manually.' });

  advEl.innerHTML = `
    <div class="advisory-heading">Structural Advisories</div>
    ${advisories.length === 0
      ? '<div class="empty-inline">Zero structural origin, orphan, or thin-content advisories detected.</div>'
      : advisories.map((a) => `
          <div class="advisory-item">
            <div class="advisory-item-top">
              <span>${escapeHtml(a.label)}</span>
              <span class="tabular-nums score-text-amber">${a.count}</span>
            </div>
            <div class="advisory-item-desc">${escapeHtml(a.desc)}</div>
          </div>
        `).join('')}
  `;
}

async function handleOneButtonFixAll() {
  if (!state.pages.length) {
    await handleStartCrawl();
  }
  if (state.pages.length) {
    runBatchAutoFix();
  }
}

function applyFilters() {
  let list = [...state.pages];

  if (state.searchTerm) {
    list = list.filter(
      (p) =>
        (p.url || '').toLowerCase().includes(state.searchTerm) ||
        (p.title || '').toLowerCase().includes(state.searchTerm) ||
        (p.metaDescription || '').toLowerCase().includes(state.searchTerm) ||
        (p.pageType || '').toLowerCase().includes(state.searchTerm)
    );
  }

  if (state.categoryFilter !== 'ALL') {
    if (state.categoryFilter === 'HAS_ISSUES') {
      list = list.filter((p) => (p.issues?.length || 0) > 0);
    } else if (state.categoryFilter === 'CLEAN') {
      list = list.filter((p) => !p.issues || p.issues.length === 0);
    } else {
      list = list.filter((p) => p.issues?.some((i) => i.category === state.categoryFilter));
    }
  }

  state.filteredPages = list;
  renderTable();
}

function renderTable() {
  const tbody = document.getElementById('pagesTableBody');
  if (!tbody) return;

  if (!state.filteredPages.length) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 2rem; color: var(--text-secondary);">No matching URLs found.</td></tr>';
    return;
  }

  tbody.innerHTML = state.filteredPages
    .map((page) => {
      const score = page.comprehensiveScore || 0;
      const scoreCls = score >= 90 ? 'score-text-green' : score >= 70 ? 'score-text-amber' : 'score-text-red';
      const issueCount = page.issues?.length || 0;
      const safeUrl = escapeHtml(page.url);
      const safeHref = safeHttpUrl(page.url);

      return `
        <tr>
          <td class="url-cell truncate" title="${safeUrl}">
            <a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="url-link">${safeUrl}</a>
          </td>
          <td class="truncate" style="max-width: 240px;" title="${escapeHtml(page.title)}">${escapeHtml(page.title || 'Untitled')}</td>
          <td class="font-mono" style="font-size: 0.75rem; color: var(--text-secondary);">${escapeHtml(page.pageType || 'WebPage')}</td>
          <td class="text-right tabular-nums ${scoreCls}">${score}/100 (${escapeHtml(page.scoreGrade || 'A')})</td>
          <td class="text-right tabular-nums ${issueCount > 0 ? 'score-text-amber' : 'score-text-green'}">${issueCount}</td>
          <td class="text-right tabular-nums">${page.inlinksCount || 0}</td>
          <td class="text-right">
            <div class="table-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-inspect-url="${safeUrl}">Inspect</button>
              <button type="button" class="btn btn-success btn-sm" data-fix-url="${safeUrl}">Fix</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  tbody.querySelectorAll('[data-inspect-url]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const page = state.pages.find((p) => p.url === btn.dataset.inspectUrl);
      if (page) openAuditDrawer(page);
    });
  });

  tbody.querySelectorAll('[data-fix-url]').forEach((btn) => {
    btn.addEventListener('click', () => autoFixPageByUrl(btn.dataset.fixUrl));
  });
}

// Live Crawl Execution
async function handleStartCrawl() {
  if (state.isCrawling) return;
  const sitemapUrl = document.getElementById('sitemapInput')?.value?.trim() || PRESETS.holistic.sitemap;
  const maxPages = Math.min(2500, Math.max(1, Number(document.getElementById('maxPagesInput')?.value || 150)));
  const startBtn = document.getElementById('startCrawlBtn');

  state.isCrawling = true;
  if (startBtn) {
    startBtn.disabled = true;
    startBtn.textContent = 'Crawling Live URLs...';
  }
  setText('engineStatusText', 'Crawling...');
  logTerminal(`[*] Starting live sitemap crawl for: ${sitemapUrl} (maxPages=${maxPages})`, 'info');

  try {
    const res = await fetch('/api/crawl/live', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sitemapUrl, baseUrl: getActiveBaseUrl(), maxPages, concurrency: 4 })
    });

    const rawText = await res.text();
    const trimmed = rawText.trim();
    const looksHtml = /^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed) || (res.headers.get('content-type') || '').toLowerCase().includes('text/html');
    if (looksHtml || !trimmed) {
      throw new Error(looksHtml ? `Server returned HTML (HTTP ${res.status}) — live backend unavailable or warming up` : `Empty response (HTTP ${res.status})`);
    }
    const data = JSON.parse(trimmed);
    if (res.ok && data.success && Array.isArray(data.pages) && data.pages.length > 0) {
      const totalDiscovered = data.totalSitemapUrls || data.summary?.totalPages || data.pages.length;
      const pct = totalDiscovered > 0 ? Number(((data.pages.length / totalDiscovered) * 100).toFixed(1)) : 100;
      state.crawlMeta = {
        totalDiscovered,
        percent: data.summary?.percent ?? pct,
        elapsedSeconds: data.summary?.elapsedSeconds ?? 0,
        avgResponseTimeMs: data.summary?.avgResponseTimeMs ?? null,
        responseTimeMeasured: Boolean(data.summary?.responseTimeMeasured),
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : []
      };
      logTerminal(`[SUCCESS] Live crawl completed (${data.pages.length} of ${totalDiscovered} URLs audited, ${pct}% coverage).`, 'success');
      setPageData(data.pages);
      showToast(`Live crawl completed: ${data.pages.length} of ${totalDiscovered} pages (${pct}%).`, 'success');
    } else {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
  } catch (err) {
    logTerminal(`[WARN] Live server crawl unavailable (${err.message}). Keeping client audit inventory active.`, 'warn');
    showToast(`Live fetch fallback active: ${err.message}`, 'error');
  } finally {
    state.isCrawling = false;
    setText('engineStatusText', 'Ready');
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.textContent = 'Execute Live Crawl';
    }
  }
}

// Client-Side Pure JS DOMParser Audit
function handleRunLocalHtmlAudit() {
  const url = document.getElementById('localHtmlUrlInput')?.value?.trim() || 'https://example.com/custom-page';
  const rawHtml = document.getElementById('localHtmlContentInput')?.value || '';
  if (!rawHtml.trim()) {
    showToast('Paste HTML markup or upload an .html file first.', 'error');
    return;
  }

  const parsedPage = parseHtmlWithDomParser(rawHtml, url);
  const existingIdx = state.pages.findIndex((p) => p.url === parsedPage.url);
  const nextPages = [...state.pages];
  if (existingIdx >= 0) nextPages[existingIdx] = parsedPage;
  else nextPages.unshift(parsedPage);

  setPageData(nextPages);
  closeAllModals();
  logTerminal(`[DOMParser] Audited local HTML document as ${parsedPage.url} (${parsedPage.issues.length} defect(s)).`, 'success');
  showToast(`Audited ${parsedPage.url} via browser DOMParser.`, 'success');
  openAuditDrawer(nextPages.find((p) => p.url === parsedPage.url));
}

function parseHtmlWithDomParser(rawHtml, rawUrl) {
  const url = normalizeCrawlUrlClient(rawUrl, getActiveBaseUrl()) || rawUrl;
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const title = (doc.querySelector('title')?.textContent || '').trim();
  const metaDesc = (doc.querySelector('meta[name="description"]')?.getAttribute('content') || '').trim();
  const rawCanonical = (doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || '').trim();
  const canonicalUrl = rawCanonical ? (normalizeCrawlUrlClient(rawCanonical, url) || rawCanonical) : '';
  const h1 = Array.from(doc.querySelectorAll('h1')).map((el) => el.textContent.trim()).filter(Boolean);
  const h2 = Array.from(doc.querySelectorAll('h2')).map((el) => el.textContent.trim()).filter(Boolean);
  const imgAudit = auditImagesSeparatingChromeClient(doc, url);
  const textContent = (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
  const wordCount = textContent ? textContent.split(' ').length : 0;

  const linkSet = new Set();
  Array.from(doc.querySelectorAll('a[href]')).forEach((a) => {
    const href = (a.getAttribute('href') || '').trim();
    if (href && !href.startsWith('#') && !href.startsWith('javascript:') && !href.startsWith('mailto:') && !href.startsWith('tel:')) {
      const normLink = normalizeCrawlUrlClient(href, url);
      if (normLink && normLink !== url) linkSet.add(normLink);
    }
  });
  const links = Array.from(linkSet);

  const { schemaJson, hasExistingSchema, schemaTypes } = extractAllJsonLdClient(doc);
  const language = detectPageLanguageClient(url, doc, title);
  const pageType = detectPageTypeClient(url, title, h1[0] || '', doc, schemaTypes);

  return evaluatePageMetrics({
    url,
    title,
    metaDescription: metaDesc,
    canonicalUrl,
    h1,
    h2,
    statusCode: 200,
    loadTimeMs: null,
    wordCount,
    pageType,
    language,
    inlinksCount: 1,
    outlinksCount: links.length,
    extractedLinks: links,
    hasExistingSchema,
    schemaJson: hasExistingSchema ? schemaJson : undefined,
    totalImages: imgAudit.totalImages,
    imagesWithoutAlt: imgAudit.imagesWithoutAlt,
    contentImagesWithoutAlt: imgAudit.contentImagesWithoutAlt,
    templateImagesWithoutAlt: imgAudit.templateChromeImagesWithoutAlt,
    rawHtml
  }, getActiveBaseUrl());
}

// Page Inspector Modal + Pixel-Width Canvas SERP Preview
function openAuditDrawer(page) {
  state.selectedPage = page;
  setText('drawerTitle', page.title || 'Page Inspector');
  setText('drawerUrl', page.url);
  setText('drawerScore', `${page.comprehensiveScore || 0}/100 (${page.scoreGrade || 'A'})`);
  setText('drawerWordCount', `${page.wordCount || 0}`);
  setText('drawerLoadTime', page.loadTimeMs && page.loadTimeMs > 0 ? `${Math.round(page.loadTimeMs)}ms` : 'Unmeasured');
  setText('drawerCanonical', page.canonicalUrl || 'Missing canonical');
  setText('drawerDesc', page.metaDescription || 'None specified');

  const issuesEl = document.getElementById('drawerIssuesList');
  if (issuesEl) {
    if (!page.issues || page.issues.length === 0) {
      issuesEl.innerHTML = '<div class="empty-inline">Zero technical SEO, Schema, or Accessibility defects detected.</div>';
    } else {
      issuesEl.innerHTML = page.issues
        .map(
          (iss) => `
          <div class="issue-item">
            <div class="issue-item-header">
              <span class="${iss.type === 'critical' ? 'score-text-red' : 'score-text-amber'}">[${escapeHtml(iss.category)}] ${escapeHtml(iss.code)}</span>
              <span style="text-transform: uppercase; color: var(--text-secondary);">${escapeHtml(iss.type)}</span>
            </div>
            <div style="margin-bottom: 0.25rem;">${escapeHtml(iss.message)}</div>
            <div style="font-size: 0.75rem; color: var(--text-secondary);"><strong>Fix:</strong> ${escapeHtml(iss.recommendation)}</div>
          </div>
        `
        )
        .join('');
    }
  }

  // SERP & Social Sandbox Setup
  const titleInput = document.getElementById('serpTitleInput');
  const descInput = document.getElementById('serpDescInput');
  if (titleInput) titleInput.value = page.title || '';
  if (descInput) descInput.value = page.metaDescription || '';
  updateSerpSandbox();

  // Schema & Fixed HTML Panes
  const schemaOut = document.getElementById('drawerSchemaOutput');
  if (schemaOut) schemaOut.textContent = JSON.stringify(page.schemaJson || generateSchemaForPage(page, getActiveBaseUrl()), null, 2);

  const fixResult = fixPageHtmlClient(page);
  const htmlOut = document.getElementById('drawerFixedHtmlOutput');
  if (htmlOut) htmlOut.textContent = fixResult.correctedHtml;

  switchDrawerTab('findings');
  document.querySelectorAll('.drawer-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.drawerTab === 'findings');
  });

  openModal('auditDrawerModal');
}

function switchDrawerTab(tabName) {
  state.drawerTab = tabName;
  document.querySelectorAll('.drawer-pane').forEach((pane) => {
    pane.hidden = pane.id !== `drawer-pane-${tabName}`;
  });
}

function updateSerpSandbox() {
  const page = state.selectedPage;
  if (!page) return;
  const title = document.getElementById('serpTitleInput')?.value || '';
  const desc = document.getElementById('serpDescInput')?.value || '';

  const titlePx = measurePixelWidth(title, '20px Arial, sans-serif');
  const descPx = measurePixelWidth(desc, '14px Arial, sans-serif');

  const titlePct = Math.min(100, Math.round((titlePx / 580) * 100));
  const descPct = Math.min(100, Math.round((descPx / 920) * 100));

  const titleBar = document.getElementById('serpTitleBar');
  if (titleBar) {
    titleBar.style.width = `${titlePct}%`;
    titleBar.className = `progress-fill ${titlePx > 580 ? 'fill-red' : titlePx >= 260 ? 'fill-green' : 'fill-amber'}`;
  }
  setText('serpTitleReadout', `${titlePx}px / 580px · ${title.length} chars ${titlePx > 580 ? '(Truncated in SERP)' : '(Fits Google SERP)'}`);

  const descBar = document.getElementById('serpDescBar');
  if (descBar) {
    descBar.style.width = `${descPct}%`;
    descBar.className = `progress-fill ${descPx > 920 ? 'fill-amber' : descPx >= 400 ? 'fill-green' : 'fill-blue'}`;
  }
  setText('serpDescReadout', `${descPx}px / 920px · ${desc.length} chars`);

  let host = 'example.com';
  let pathStr = '/';
  try {
    const u = new URL(page.url);
    host = u.hostname;
    pathStr = u.pathname === '/' ? '' : u.pathname.split('/').filter(Boolean).join(' › ');
  } catch {}

  const breadcrumb = pathStr ? `${host} › ${pathStr}` : host;
  const truncatedTitle = titlePx > 580 ? `${title.slice(0, Math.max(20, Math.floor(title.length * (560 / titlePx))))}...` : (title || 'Untitled Document');
  const truncatedDesc = desc.length > 158 ? `${desc.slice(0, 155)}...` : (desc || 'No meta description present.');

  setText('serpDesktopBreadcrumb', breadcrumb);
  setText('serpDesktopTitle', truncatedTitle);
  setText('serpDesktopDesc', truncatedDesc);

  setText('serpMobileBreadcrumb', breadcrumb);
  setText('serpMobileTitle', truncatedTitle);
  setText('serpMobileDesc', truncatedDesc);

  setText('ogPreviewDomain', host);
  setText('ogPreviewTitle', title || 'Untitled Document');
  setText('ogPreviewDesc', desc || 'Preview snippet for social sharing.');
}

// Heatmap Renderer
function renderHeatmap() {
  const grid = document.getElementById('heatmapGrid');
  if (!grid) return;

  const key = state.heatmapMetric;
  grid.innerHTML = state.pages
    .map((p) => {
      const val = Number(p[key] || 0);
      const isInlink = key === 'inlinksCount';
      const tileCls = isInlink
        ? (val >= 8 ? 'tile-green' : val >= 3 ? 'tile-amber' : 'tile-red')
        : (val >= 90 ? 'tile-green' : val >= 70 ? 'tile-amber' : 'tile-red');

      return `
        <button type="button" class="heatmap-tile ${tileCls}" data-heatmap-url="${escapeHtml(p.url)}">
          <div class="tile-top">
            <span class="tile-score">${val}${isInlink ? '' : '%'}</span>
            <span class="tile-meta">${p.issues?.length || 0} defect(s)</span>
          </div>
          <div class="tile-url truncate" title="${escapeHtml(p.url)}">${escapeHtml(shortPath(p.url))}</div>
          <div class="tile-meta truncate">${escapeHtml(p.pageType || 'WebPage')} · ${p.wordCount || 0} words</div>
        </button>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-heatmap-url]').forEach((tile) => {
    tile.addEventListener('click', () => {
      const page = state.pages.find((p) => p.url === tile.dataset.heatmapUrl);
      if (page) openAuditDrawer(page);
    });
  });
}

function renderGraphStats() {
  const bar = document.getElementById('graphStatsBar');
  if (!bar) return;
  const totalEdges = state.pages.reduce((s, p) => s + (p.extractedLinks?.length || 0), 0);
  const orphans = state.pages.filter((p) => (p.inlinksCount || 0) === 0).length;
  bar.innerHTML = `
    <span class="tabular-nums"><strong>${state.pages.length}</strong> Nodes</span>
    <span class="tabular-nums"><strong>${totalEdges}</strong> Directed Internal Links</span>
    <span class="tabular-nums"><strong>${orphans}</strong> Orphan Candidates</span>
  `;
}

// Pure JS HTML & Schema Remediation Engine
function trimWordsClient(text, maxLen, ellipsis = '') {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const budget = Math.max(10, maxLen - ellipsis.length);
  const sliced = clean.slice(0, budget);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(budget * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[,\s:;|–—-]+$/g, '')}${ellipsis}`;
}

function deriveBrandClient(doc, rawTitle, baseUrl) {
  const ogSiteName = doc?.querySelector('meta[property="og:site_name"]')?.getAttribute('content')?.trim();
  if (ogSiteName && ogSiteName.length >= 2 && ogSiteName.length <= 60) return ogSiteName;
  const sepMatch = String(rawTitle || '').match(/\s(?:\||—|–|-)\s([^|—–-]+)$/);
  if (sepMatch && sepMatch[1]) {
    const tail = sepMatch[1].trim();
    if (tail.length >= 2 && tail.length <= 50) return tail;
  }
  try {
    return new URL(baseUrl).hostname.replace(/^www\./i, '');
  } catch {
    return 'Website';
  }
}

function dedupeHeadSelector(doc, selector, label, applied) {
  const els = Array.from(doc.querySelectorAll(selector));
  if (els.length > 1) {
    els.slice(1).forEach((el) => el.remove());
    applied.push(`Removed ${els.length - 1} duplicate ${label}`);
  }
}

function fixPageHtmlClient(page) {
  const baseUrl = getActiveBaseUrl();
  const applied = [];
  const normPageUrl = normalizeCrawlUrlClient(page.url, baseUrl) || page.url;
  const sourceHtml =
    page.rawHtml ||
    `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(page.title || 'Page')}</title></head><body><main><h1>${escapeHtml((page.h1 && page.h1[0]) || page.title || 'Page')}</h1><p>${escapeHtml(page.metaDescription || 'Structured page overview.')}</p></main></body></html>`;

  const parser = new DOMParser();
  const doc = parser.parseFromString(sourceHtml, 'text/html');

  // Deduplicate conflicting <head> tags
  dedupeHeadSelector(doc, 'title', '<title> tag(s)', applied);
  dedupeHeadSelector(doc, 'meta[name="description"]', '<meta name="description"> tag(s)', applied);
  dedupeHeadSelector(doc, 'link[rel="canonical"]', '<link rel="canonical"> tag(s)', applied);
  dedupeHeadSelector(doc, 'meta[name="viewport"]', '<meta name="viewport"> tag(s)', applied);
  dedupeHeadSelector(doc, 'meta[name="robots"]', '<meta name="robots"> tag(s)', applied);

  const extractedExisting = extractAllJsonLdClient(doc);
  const resolvedLang = doc.documentElement.getAttribute('lang')?.trim() || page.language || detectPageLanguageClient(normPageUrl, doc, page.title);
  if (!doc.documentElement.getAttribute('lang')) {
    doc.documentElement.setAttribute('lang', resolvedLang);
    applied.push(`Added lang="${resolvedLang}"`);
  }
  const baseLang = resolvedLang.split('-')[0].toLowerCase();
  if (['ar', 'he', 'fa', 'ur'].includes(baseLang) && !doc.documentElement.getAttribute('dir')) {
    doc.documentElement.setAttribute('dir', 'rtl');
    applied.push(`Added dir="rtl" for ${baseLang}`);
  }

  if (!doc.querySelector('meta[charset], meta[http-equiv="Content-Type"]')) {
    const charsetEl = doc.createElement('meta');
    charsetEl.setAttribute('charset', 'UTF-8');
    doc.head.insertBefore(charsetEl, doc.head.firstChild);
    applied.push('Added <meta charset="UTF-8">');
  }

  if (!doc.querySelector('meta[name="viewport"]')) {
    const vp = doc.createElement('meta');
    vp.setAttribute('name', 'viewport');
    vp.setAttribute('content', 'width=device-width, initial-scale=1.0');
    doc.head.appendChild(vp);
    applied.push('Added responsive viewport meta');
  }

  // AI-ready robots snippet directive (respect existing noindex)
  const existingRobotsEl = doc.querySelector('meta[name="robots"]');
  const existingRobots = existingRobotsEl?.getAttribute('content')?.trim() || '';
  if (!existingRobots) {
    setOrCreateMeta(doc, 'name', 'robots', 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1');
    applied.push('Added AI-ready robots snippet directives');
  } else if (!/noindex|nosnippet|max-snippet/i.test(existingRobots)) {
    existingRobotsEl.setAttribute('content', `${existingRobots.replace(/,\s*$/, '')}, max-snippet:-1, max-image-preview:large, max-video-preview:-1`);
    applied.push('Upgraded robots meta with max-snippet directives');
  }

  const rawTitle = (doc.querySelector('title')?.textContent || page.title || '').replace(/\s+/g, ' ').trim();
  const brandName = deriveBrandClient(doc, rawTitle, baseUrl);
  const domH1s = Array.from(doc.querySelectorAll('h1')).map((el) => el.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const isGenericTitle = /^(?:untitled(?:\s+page)?|home|index|document|page|welcome)$/i.test(rawTitle);

  let cleanTitle = rawTitle;
  if (!cleanTitle || isGenericTitle) {
    const baseSubj = domH1s[0] || shortPath(normPageUrl).replace(/[/-]+/g, ' ').trim() || brandName;
    cleanTitle = trimWordsClient(brandName && !baseSubj.toLowerCase().includes(brandName.toLowerCase()) ? `${baseSubj} | ${brandName}` : baseSubj, 60);
    applied.push('Synthesized missing <title>');
  } else if (cleanTitle.length < 30 && brandName && !cleanTitle.toLowerCase().includes(brandName.toLowerCase())) {
    cleanTitle = trimWordsClient(`${cleanTitle} | ${brandName}`, 60);
    applied.push('Expanded short <title> with site brand');
  } else if (cleanTitle.length > 65) {
    cleanTitle = trimWordsClient(cleanTitle, 60);
    applied.push('Trimmed oversized <title> cleanly at word boundary');
  }

  let cleanDesc = (doc.querySelector('meta[name="description"]')?.getAttribute('content') || page.metaDescription || '').replace(/\s+/g, ' ').trim();
  if (!cleanDesc || cleanDesc.length < 60) {
    const leadP = doc.querySelector('main p, article p, p')?.textContent?.replace(/\s+/g, ' ').trim() || '';
    if (leadP.length >= 60) {
      cleanDesc = trimWordsClient(leadP, 157, leadP.length > 157 ? '...' : '');
    } else {
      const subj = cleanTitle.split(/\s(?:\||—|–)\s/)[0].trim();
      cleanDesc = baseLang === 'en'
        ? trimWordsClient(`Explore ${subj} at ${brandName}. Access verified documentation, structured resources, and key technical guidance.`, 157)
        : trimWordsClient([cleanDesc, leadP, subj, brandName].filter(Boolean).join(' — '), 157);
    }
    applied.push('Generated optimized <meta name="description">');
  } else if (cleanDesc.length > 160) {
    cleanDesc = trimWordsClient(cleanDesc, 157, '...');
    applied.push('Trimmed oversized meta description at word boundary');
  }

  const canonical = normalizeCrawlUrlClient(page.canonicalUrl || doc.querySelector('link[rel="canonical"]')?.getAttribute('href') || normPageUrl, normPageUrl) || normPageUrl;
  if (!doc.querySelector('link[rel="canonical"]')) {
    applied.push('Injected self-referencing canonical URL');
  }

  let titleEl = doc.querySelector('title');
  if (!titleEl) {
    titleEl = doc.createElement('title');
    doc.head.appendChild(titleEl);
  }
  titleEl.textContent = cleanTitle;

  setOrCreateMeta(doc, 'name', 'description', cleanDesc);
  setOrCreateMeta(doc, 'property', 'og:title', cleanTitle);
  setOrCreateMeta(doc, 'property', 'og:description', cleanDesc);
  setOrCreateMeta(doc, 'property', 'og:url', canonical);
  if (!doc.querySelector('meta[property="og:type"]')) {
    setOrCreateMeta(doc, 'property', 'og:type', page.pageType === 'TechArticle' ? 'article' : 'website');
  }
  if (!doc.querySelector('meta[property="og:site_name"]')) {
    setOrCreateMeta(doc, 'property', 'og:site_name', brandName);
  }
  const hasOgImg = Boolean(doc.querySelector('meta[property="og:image"]')?.getAttribute('content'));
  setOrCreateMeta(doc, 'name', 'twitter:card', hasOgImg ? 'summary_large_image' : 'summary');
  setOrCreateMeta(doc, 'name', 'twitter:title', cleanTitle);
  setOrCreateMeta(doc, 'name', 'twitter:description', cleanDesc);

  let canonicalEl = doc.querySelector('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = doc.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    doc.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', canonical);

  // Clean empty headings and enforce single <h1> preserving inner markup
  Array.from(doc.querySelectorAll('h1, h2, h3, h4, h5, h6')).forEach((h) => {
    if (!h.textContent.trim() && !h.querySelector('img[alt]')) h.remove();
  });

  const h1Els = Array.from(doc.querySelectorAll('h1'));
  const defaultH1Text = cleanTitle.split(/\s(?:\||—|–)\s/)[0].trim() || cleanTitle;
  if (h1Els.length === 0) {
    const newH1 = doc.createElement('h1');
    newH1.textContent = defaultH1Text;
    const targetParent = doc.querySelector('main') || doc.body;
    targetParent.insertBefore(newH1, targetParent.firstChild);
    applied.push('Added semantic primary <h1>');
  } else if (h1Els.length > 1) {
    h1Els.slice(1).forEach((dup) => {
      const h2 = doc.createElement('h2');
      while (dup.firstChild) h2.appendChild(dup.firstChild);
      dup.replaceWith(h2);
    });
    applied.push(`Demoted ${h1Els.length - 1} duplicate <h1> tag(s) to <h2>`);
  }

  // Restore missing img alt using aria-label, title, header logo, or filename clues
  let restoredAlts = 0;
  Array.from(doc.querySelectorAll('img')).forEach((img, idx) => {
    const ariaHidden = (img.getAttribute('aria-hidden') || '').toLowerCase() === 'true';
    const role = (img.getAttribute('role') || '').toLowerCase();
    if (ariaHidden || role === 'presentation' || role === 'none') return;
    const alt = img.getAttribute('alt');
    if (alt === null || !alt.trim()) {
      const label = img.getAttribute('aria-label')?.trim() || img.getAttribute('title')?.trim();
      const src = (img.getAttribute('src') || img.getAttribute('data-src') || '').trim();
      const inChrome = Boolean(img.closest('header, nav, footer'));
      let inferredAlt = label;
      if (!inferredAlt && inChrome && /logo/i.test(`${img.className} ${img.id} ${src}`)) {
        inferredAlt = `${brandName} logo`;
      }
      if (!inferredAlt && src) {
        const fname = (src.split('/').pop()?.split('?')[0]?.replace(/\.[^/.]+$/, '') || '').replace(/[-_]+/g, ' ').trim();
        if (fname.length >= 3 && !/^[a-f0-9]{8,}$/i.test(fname)) {
          inferredAlt = `${fname.replace(/\b\w/g, (c) => c.toUpperCase())} — ${defaultH1Text}`;
        }
      }
      img.setAttribute('alt', inferredAlt || `${defaultH1Text} visual (${idx + 1})`);
      restoredAlts++;
    }
  });
  if (restoredAlts > 0) applied.push(`Restored descriptive alt attributes on ${restoredAlts} image(s)`);

  // Link security & equity hygiene
  Array.from(doc.querySelectorAll('a[href]')).forEach((a) => {
    if ((a.getAttribute('target') || '').toLowerCase() === '_blank') {
      const tokens = (a.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
      if (!tokens.includes('noopener')) tokens.push('noopener');
      if (!tokens.includes('noreferrer')) tokens.push('noreferrer');
      a.setAttribute('rel', tokens.join(' '));
    }
  });

  // Preserve rich existing @graph JSON-LD if present, otherwise synthesize fallback @graph
  const finalH1s = Array.from(doc.querySelectorAll('h1')).map((el) => el.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const fallbackSchema = generateSchemaForPage({ ...page, url: normPageUrl, title: cleanTitle, metaDescription: cleanDesc, h1: finalH1s, language: baseLang }, baseUrl);
  const finalSchemaObj = extractedExisting.hasExistingSchema
    ? extractedExisting.schemaJson
    : (page.hasExistingSchema && page.schemaJson && Object.keys(page.schemaJson).length > 0 ? page.schemaJson : fallbackSchema);

  Array.from(doc.querySelectorAll('script[type="application/ld+json"]')).forEach((el) => el.remove());
  const ldScript = doc.createElement('script');
  ldScript.setAttribute('type', 'application/ld+json');
  ldScript.textContent = `\n${JSON.stringify(finalSchemaObj, null, 2).replace(/<\/script/gi, '<\\/script')}\n`;
  doc.head.appendChild(ldScript);
  applied.push(
    extractedExisting.hasExistingSchema
      ? 'Preserved existing Schema.org @graph JSON-LD'
      : `Embedded Schema.org ${Array.isArray(finalSchemaObj['@graph']) ? `@graph (${finalSchemaObj['@graph'].length} entities)` : (finalSchemaObj['@type'] || page.pageType || 'WebPage')} JSON-LD`
  );

  const correctedHtml = `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;

  return {
    url: normPageUrl,
    originalHtml: sourceHtml,
    correctedHtml,
    appliedFixes: applied,
    cleanTitle,
    cleanDesc,
    canonical,
    h1: finalH1s,
    language: baseLang,
    schemaObj: finalSchemaObj
  };
}

function setOrCreateMeta(doc, attrName, attrValue, content) {
  const existing = Array.from(doc.querySelectorAll(`meta[${attrName}="${attrValue}"]`));
  if (existing.length > 1) existing.slice(1).forEach((el) => el.remove());
  let el = existing[0];
  if (!el) {
    el = doc.createElement('meta');
    el.setAttribute(attrName, attrValue);
    doc.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function buildReauditedPageState(origPage, fixed, baseUrl) {
  return evaluatePageMetrics(
    {
      ...origPage,
      url: fixed.url,
      title: fixed.cleanTitle,
      metaDescription: fixed.cleanDesc,
      canonicalUrl: fixed.canonical,
      language: fixed.language,
      h1: fixed.h1.length ? fixed.h1 : [fixed.cleanTitle],
      imagesWithoutAlt: 0,
      contentImagesWithoutAlt: 0,
      issues: undefined,
      seoScore: undefined,
      schemaScore: undefined,
      aeoScore: undefined,
      comprehensiveScore: undefined,
      scoreGrade: undefined,
      schemaJson: fixed.schemaObj,
      hasExistingSchema: true,
      schemaValid: true,
      rawHtml: fixed.correctedHtml
    },
    baseUrl
  );
}

function autoFixPageByUrl(url) {
  const idx = state.pages.findIndex((p) => p.url === url);
  if (idx < 0) return;

  const baseUrl = getActiveBaseUrl();
  const fixed = fixPageHtmlClient(state.pages[idx]);
  const updated = buildReauditedPageState(state.pages[idx], fixed, baseUrl);
  state.pages[idx] = updated;

  setPageData(state.pages);
  logTerminal(`[AUTO-FIX] Repaired ${url} (${updated.comprehensiveScore}/100 ${updated.scoreGrade}): ${fixed.appliedFixes.join(', ')}.`, 'success');
  showToast(`Repaired ${shortPath(url)} -> ${updated.comprehensiveScore}/100 (${updated.scoreGrade})`, 'success');
}

function runBatchAutoFix() {
  if (!state.pages.length) return;
  const baseUrl = getActiveBaseUrl();
  state.fixResults = state.pages.map((p) => fixPageHtmlClient(p));

  const updatedPages = state.pages.map((p, idx) => buildReauditedPageState(p, state.fixResults[idx], baseUrl));

  state.selectedFixUrl = state.fixResults[0]?.url || '';
  setPageData(updatedPages);
  renderFixerWorkspace();

  const dlZipBtn = document.getElementById('downloadFixedZipBtn');
  if (dlZipBtn) dlZipBtn.disabled = false;

  logTerminal(`[AUTO-FIX] Batch HTML & Schema remediation complete across ${state.fixResults.length} pages.`, 'success');
  showToast(`Auto-fixed ${state.fixResults.length} pages cleanly.`, 'success');
}

function renderFixerWorkspace() {
  const emptyEl = document.getElementById('fixerEmptyState');
  const wsEl = document.getElementById('fixerWorkspace');
  const listEl = document.getElementById('fixerPageList');
  if (!emptyEl || !wsEl || !listEl) return;

  if (!state.fixResults.length) {
    emptyEl.hidden = false;
    wsEl.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  wsEl.hidden = false;

  listEl.innerHTML = state.fixResults
    .map(
      (item) => `
      <button type="button" class="fixer-page-item ${item.url === state.selectedFixUrl ? 'active' : ''}" data-select-fix="${escapeHtml(item.url)}">
        <span class="truncate font-mono">${escapeHtml(shortPath(item.url))}</span>
        <span class="tabular-nums">${item.appliedFixes.length} fixes</span>
      </button>
    `
    )
    .join('');

  listEl.querySelectorAll('[data-select-fix]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedFixUrl = btn.dataset.selectFix;
      renderFixerWorkspace();
    });
  });

  const active = state.fixResults.find((f) => f.url === state.selectedFixUrl) || state.fixResults[0];
  if (active) {
    setText('fixerSelectedUrl', active.url);
    setText('fixerAppliedList', `Applied: ${active.appliedFixes.join(' · ')}`);
    setText('fixerOriginalHtml', active.originalHtml);
    setText('fixerCleanHtml', active.correctedHtml);
  }
}

function handleDownloadSingleFixedHtml() {
  const active = state.fixResults.find((f) => f.url === state.selectedFixUrl);
  if (!active) return;
  downloadTextFile(slugFilename(active.url), active.correctedHtml, 'text/html;charset=utf-8');
}

function handleDownloadFixedHtmlZip() {
  if (!state.fixResults.length) return;
  const files = {};
  const used = new Set();
  const manifestPages = [];
  const csvRows = ['URL,Output File,Fixes Applied,Changes'];

  state.fixResults.forEach((f) => {
    const rawName = slugFilename(f.url);
    const base = rawName.replace(/\.html$/i, '');
    let candidate = rawName;
    if (used.has(candidate)) {
      let suffix = 2;
      while (used.has(`${base}_${suffix}.html`)) suffix++;
      candidate = `${base}_${suffix}.html`;
    }
    used.add(candidate);

    const outPath = `html_pages/${candidate}`;
    files[outPath] = f.correctedHtml;
    manifestPages.push({
      url: f.url,
      outputFile: outPath,
      canonicalUrl: f.canonical,
      title: f.cleanTitle,
      language: f.language || 'en',
      fixesAppliedCount: f.appliedFixes.length
    });
    const safeUrl = `"${String(f.url).replace(/"/g, '""')}"`;
    const safeChanges = `"${f.appliedFixes.join('; ').replace(/"/g, '""')}"`;
    csvRows.push(`${safeUrl},"${outPath}",${f.appliedFixes.length},${safeChanges}`);
  });

  files['manifest.json'] = JSON.stringify({ generatedAt: new Date().toISOString(), totalPages: state.fixResults.length, pages: manifestPages }, null, 2);
  files['fixes_applied_report.csv'] = csvRows.join('\n');
  files['README.txt'] = `Clean Repaired HTML5 Bundle\nGenerated: ${new Date().toISOString()}\nPages Fixed: ${state.fixResults.length}\nSee manifest.json for URL-to-file mapping.\n`;
  const zipBlob = buildPureZipBlob(files);
  triggerBlobDownload(`clean-html-bundle-${Date.now()}.zip`, zipBlob);
  logTerminal(`[ZIP] Generated Pure JS Clean HTML ZIP archive (${state.fixResults.length} pages + manifest.json).`, 'success');
}

// GEO (llms.txt), Live robots.txt Check & Time Machine Diff
function buildLlmsTxt(pages, baseUrl, fullMode = false) {
  const host = (() => {
    try { return new URL(baseUrl).hostname; } catch { return 'site'; }
  })();
  const totalDiscovered = Math.max(pages.length, state.crawlMeta?.totalDiscovered || pages.length);
  const coveragePct = totalDiscovered > 0 ? Number(((pages.length / totalDiscovered) * 100).toFixed(1)) : 100;
  const avgScore = pages.length
    ? Math.round(pages.reduce((s, p) => s + (p.comprehensiveScore ?? p.healthScore ?? 70), 0) / pages.length)
    : 0;
  const preExistingSchemas = pages.filter((p) => p.hasExistingSchema === true).length;
  const exportedSchemas = pages.filter((p) => p.schemaValid || (p.schemaJson && Object.keys(p.schemaJson).length > 0)).length;

  const header = [
    `# ${host}`,
    `> Structured machine-readable index generated by Site Intelligence Platform from ${pages.length} of ${totalDiscovered} discovered pages (${coveragePct}% coverage).`,
    '',
    `- Audited Pages: ${pages.length} of ${totalDiscovered} (${coveragePct}%)`,
    `- Average Health Score: ${avgScore}/100`,
    `- On-Page Pre-Existing Schemas: ${preExistingSchemas}/${pages.length} detected`,
    `- Exported Validated JSON-LD Schemas: ${exportedSchemas}/${pages.length} valid`,
    '',
    '## Key Audited Pages',
    ''
  ];

  const sorted = [...pages].sort((a, b) => (b.inlinksCount || 0) - (a.inlinksCount || 0));
  const lines = sorted.map((p) => {
    const title = (p.title || shortPath(p.url)).replace(/\n/g, ' ');
    const desc = (p.metaDescription || '').replace(/\n/g, ' ');
    if (!fullMode) {
      return `- [${title}](${p.url})${desc ? `: ${desc}` : ''}`;
    }
    return [
      `### ${title}`,
      `- URL: ${p.url}`,
      `- Schema Type: ${p.pageType || 'WebPage'}`,
      `- Words: ${p.wordCount || 0} | Health: ${p.comprehensiveScore ?? p.healthScore ?? 70}/100`,
      desc ? `- Summary: ${desc}` : '',
      ''
    ].filter(Boolean).join('\n');
  });

  return [...header, ...lines].join('\n');
}

function getActiveLlmsText() {
  return buildLlmsTxt(state.pages, getActiveBaseUrl(), state.llmsMode === 'full');
}

function renderGeoAndDiff() {
  const kpiEl = document.getElementById('geoKpiStrip');
  const pages = state.pages;
  const n = Math.max(1, pages.length);

  const avgAeo = Math.round(pages.reduce((s, p) => s + (p.aeoScore || 0), 0) / n);
  const ssrPct = Math.round((pages.filter((p) => (p.wordCount || 0) >= 150).length / n) * 100);
  const schemaPct = Math.round((pages.filter((p) => p.schemaJson?.sameAs?.length > 0).length / n) * 100);
  const avgWords = Math.round(pages.reduce((s, p) => s + (p.wordCount || 0), 0) / n);

  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="kpi-box"><div class="kpi-box-label">Overall GEO Score</div><div class="kpi-box-val">${avgAeo}/100</div><div class="kpi-box-sub">AI answer citability</div></div>
      <div class="kpi-box"><div class="kpi-box-label">SSR Text Visibility</div><div class="kpi-box-val">${ssrPct}%</div><div class="kpi-box-sub">Avg ${avgWords} words/page</div></div>
      <div class="kpi-box"><div class="kpi-box-label">Entity sameAs Graph</div><div class="kpi-box-val">${schemaPct}%</div><div class="kpi-box-sub">Wikidata &amp; org disambiguation</div></div>
      <div class="kpi-box"><div class="kpi-box-label">Audited Corpus</div><div class="kpi-box-val">${pages.length}</div><div class="kpi-box-sub">URLs indexed for llms.txt</div></div>
    `;
  }

  setText('llmsPreviewCode', getActiveLlmsText());
  populateDiffSelectors();
  renderDiffComparison();
}

async function handleCheckLiveRobots() {
  const area = document.getElementById('robotsOutputArea');
  const btn = document.getElementById('checkRobotsBtn');
  if (!area) return;

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Checking...';
  }

  try {
    const res = await fetch('/api/aeo/robots-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ baseUrl: getActiveBaseUrl() })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || `HTTP ${res.status}`);

    const rows = (data.directives || [])
      .map(
        (d) => `
        <div class="robots-row">
          <div>
            <strong>${escapeHtml(d.bot)}</strong> <span style="color: var(--text-secondary);">· ${escapeHtml(d.vendor)}</span>
            <div style="color: var(--text-secondary);">${escapeHtml(d.purpose)}</div>
          </div>
          <span class="${d.status === 'allowed' ? 'score-text-green' : d.status === 'blocked' ? 'score-text-red' : 'score-text-amber'}" style="text-transform: capitalize;">
            ${escapeHtml(d.status)}
          </span>
        </div>
      `
      )
      .join('');

    area.innerHTML = `
      <div class="font-mono" style="font-size: 0.75rem; margin-bottom: 0.5rem;">Source: ${escapeHtml(data.robotsUrl)} (${data.found ? 'Found' : 'No robots.txt — open by default'})</div>
      <div class="robots-list">${rows}</div>
    `;
  } catch (err) {
    area.innerHTML = `<div class="toast-banner toast-error">Could not inspect live robots.txt: ${escapeHtml(err.message)}</div>`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Check Live robots.txt';
    }
  }
}

function getStoredSnapshots() {
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function handleSaveSnapshot() {
  if (!state.pages.length) return;
  const labelInput = document.getElementById('snapshotLabelInput');
  const label = labelInput?.value?.trim() || `${getActiveBaseUrl().replace(/^https?:\/\//, '')} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const avgHealth = Math.round(state.pages.reduce((s, p) => s + (p.comprehensiveScore || 0), 0) / state.pages.length);
  const critCount = state.pages.reduce((s, p) => s + (p.issues?.filter((i) => i.type === 'critical').length || 0), 0);

  const snap = {
    id: `snap_${Date.now().toString(36)}`,
    label,
    createdAt: new Date().toISOString(),
    avgHealthScore: avgHealth,
    criticalCount: critCount,
    totalPages: state.pages.length,
    pages: state.pages.map((p) => ({
      url: p.url,
      healthScore: p.comprehensiveScore || 0,
      criticalCount: p.issues?.filter((i) => i.type === 'critical').length || 0,
      title: p.title || '',
      canonicalUrl: p.canonicalUrl || ''
    }))
  };

  const next = [snap, ...getStoredSnapshots()].slice(0, 12);
  localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(next));
  if (labelInput) labelInput.value = '';
  populateDiffSelectors(snap.id);
  renderDiffComparison();
  showToast(`Saved crawl baseline "${label}".`, 'success');
}

function populateDiffSelectors(preferId) {
  const snaps = getStoredSnapshots();
  const row = document.getElementById('diffSelectorsRow');
  const baseSel = document.getElementById('diffBaselineSelect');
  const targetSel = document.getElementById('diffTargetSelect');
  if (!row || !baseSel || !targetSel) return;

  if (!snaps.length) {
    row.hidden = true;
    return;
  }
  row.hidden = false;

  const optsHtml = snaps
    .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)} (${s.totalPages} pages · ${s.avgHealthScore}/100)</option>`)
    .join('');

  baseSel.innerHTML = optsHtml;
  if (preferId) baseSel.value = preferId;

  targetSel.innerHTML = `<option value="current">Current Live Crawl (${state.pages.length} pages)</option>${optsHtml}`;
}

function renderDiffComparison() {
  const snaps = getStoredSnapshots();
  const strip = document.getElementById('diffSummaryStrip');
  const container = document.getElementById('diffTableContainer');
  if (!strip || !container) return;

  if (!snaps.length) {
    strip.hidden = true;
    container.innerHTML = '<div class="empty-inline">No saved baseline snapshots yet. Save a baseline before running Auto-Fix or re-crawling.</div>';
    return;
  }

  const baseId = document.getElementById('diffBaselineSelect')?.value || snaps[0].id;
  const targetId = document.getElementById('diffTargetSelect')?.value || 'current';
  const baseline = snaps.find((s) => s.id === baseId) || snaps[0];

  const avgNow = state.pages.length
    ? Math.round(state.pages.reduce((s, p) => s + (p.comprehensiveScore || 0), 0) / state.pages.length)
    : 0;
  const critNow = state.pages.reduce((s, p) => s + (p.issues?.filter((i) => i.type === 'critical').length || 0), 0);

  const target =
    targetId === 'current'
      ? {
          label: 'Current Live Crawl',
          avgHealthScore: avgNow,
          criticalCount: critNow,
          pages: state.pages.map((p) => ({
            url: p.url,
            healthScore: p.comprehensiveScore || 0,
            criticalCount: p.issues?.filter((i) => i.type === 'critical').length || 0,
            title: p.title || '',
            canonicalUrl: p.canonicalUrl || ''
          }))
        }
      : snaps.find((s) => s.id === targetId) || snaps[0];

  const baseMap = new Map(baseline.pages.map((p) => [p.url, p]));
  const targetMap = new Map(target.pages.map((p) => [p.url, p]));
  const urls = Array.from(new Set([...baseMap.keys(), ...targetMap.keys()]));

  let improved = 0;
  let regressed = 0;
  let added = 0;
  let removed = 0;

  const rows = urls.map((url) => {
    const b = baseMap.get(url);
    const t = targetMap.get(url);
    if (!b && t) {
      added++;
      return { change: 'Added', cls: 'score-text-green', url, scoreText: `${t.healthScore}`, notes: 'New URL in target crawl' };
    }
    if (b && !t) {
      removed++;
      return { change: 'Removed', cls: 'score-text-red', url, scoreText: `${b.healthScore} -> Removed`, notes: 'Missing from target crawl' };
    }
    const delta = t.healthScore - b.healthScore;
    const notes = [];
    if (b.title !== t.title) notes.push('Title updated');
    if (b.canonicalUrl !== t.canonicalUrl) notes.push('Canonical updated');
    if (b.criticalCount !== t.criticalCount) notes.push(`Critical issues ${t.criticalCount - b.criticalCount > 0 ? '+' : ''}${t.criticalCount - b.criticalCount}`);

    if (delta >= 3 || t.criticalCount < b.criticalCount) {
      improved++;
      return { change: 'Improved', cls: 'score-text-green', url, scoreText: `${b.healthScore} -> ${t.healthScore}`, notes: notes.join(' · ') || 'Score increased' };
    }
    if (delta <= -3 || t.criticalCount > b.criticalCount) {
      regressed++;
      return { change: 'Regressed', cls: 'score-text-red', url, scoreText: `${b.healthScore} -> ${t.healthScore}`, notes: notes.join(' · ') || 'Score dropped' };
    }
    return { change: notes.length ? 'Modified' : 'Unchanged', cls: '', url, scoreText: `${b.healthScore} -> ${t.healthScore}`, notes: notes.join(' · ') || 'No changes' };
  });

  const scoreDelta = target.avgHealthScore - baseline.avgHealthScore;
  const critDelta = target.criticalCount - baseline.criticalCount;

  strip.hidden = false;
  strip.innerHTML = `
    <div class="kpi-box"><div class="kpi-box-label">Health Delta</div><div class="kpi-box-val ${scoreDelta > 0 ? 'score-text-green' : scoreDelta < 0 ? 'score-text-red' : ''}">${scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta} pts</div></div>
    <div class="kpi-box"><div class="kpi-box-label">Critical Delta</div><div class="kpi-box-val ${critDelta < 0 ? 'score-text-green' : critDelta > 0 ? 'score-text-red' : ''}">${critDelta > 0 ? `+${critDelta}` : critDelta}</div></div>
    <div class="kpi-box"><div class="kpi-box-label">Improved</div><div class="kpi-box-val score-text-green">${improved}</div></div>
    <div class="kpi-box"><div class="kpi-box-label">Regressed</div><div class="kpi-box-val score-text-red">${regressed}</div></div>
    <div class="kpi-box"><div class="kpi-box-label">Added / Removed</div><div class="kpi-box-val">+${added} / -${removed}</div></div>
  `;

  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead><tr><th>Status</th><th>URL</th><th class="text-right">Score Delta</th><th>Detected Changes</th></tr></thead>
        <tbody>
          ${rows.map((r) => `
            <tr>
              <td class="${r.cls}">${escapeHtml(r.change)}</td>
              <td class="url-cell truncate">${escapeHtml(r.url)}</td>
              <td class="text-right font-mono tabular-nums">${escapeHtml(r.scoreText)}</td>
              <td>${escapeHtml(r.notes)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

// Data Transfer & Secured API Hub
function buildSummaryPayload() {
  const n = Math.max(1, state.pages.length);
  const avgHealth = state.pages.length
    ? Math.round(state.pages.reduce((s, p) => s + (p.comprehensiveScore ?? p.healthScore ?? 0), 0) / n)
    : 0;
  const totalDiscovered = Math.max(state.pages.length, state.crawlMeta?.totalDiscovered || state.pages.length);
  const coveragePct = totalDiscovered > 0 ? Number(((state.pages.length / totalDiscovered) * 100).toFixed(1)) : 100;
  const measuredTimes = state.pages.filter((p) => typeof p.loadTimeMs === 'number' && p.loadTimeMs > 0).map((p) => p.loadTimeMs);
  const avgResponseTimeMs = measuredTimes.length > 0
    ? Math.round(measuredTimes.reduce((a, b) => a + b, 0) / measuredTimes.length)
    : (state.crawlMeta?.avgResponseTimeMs ?? null);

  const uniqueEdges = new Set();
  state.pages.forEach((p) => {
    const normSrc = normalizeCrawlUrlClient(p.url) || p.url;
    (p.extractedLinks || []).forEach((t) => {
      const normTgt = normalizeCrawlUrlClient(t, normSrc) || t;
      if (normTgt && normTgt !== normSrc) uniqueEdges.add(`${normSrc}\t${normTgt}`);
    });
  });

  return {
    taskId: `html-${Date.now().toString(36)}`,
    status: 'done',
    totalPages: totalDiscovered,
    crawledPages: state.pages.length,
    percent: coveragePct,
    coveragePercent: coveragePct,
    elapsedSeconds: state.crawlMeta?.elapsedSeconds ?? 0,
    criticalIssuesCount: state.pages.reduce((s, p) => s + (p.issues?.filter((i) => i.type === 'critical').length || 0), 0),
    warningIssuesCount: state.pages.reduce((s, p) => s + (p.issues?.filter((i) => i.type === 'warning').length || 0), 0),
    noticeIssuesCount: state.pages.reduce((s, p) => s + (p.issues?.filter((i) => i.type === 'notice').length || 0), 0),
    totalLinksFound: uniqueEdges.size,
    schemasGeneratedCount: state.pages.filter((p) => p.schemaValid).length,
    existingSchemasCount: state.pages.filter((p) => p.hasExistingSchema === true).length,
    aiSuggestionsCount: (state.crawlMeta?.suggestions || []).length,
    avgResponseTimeMs,
    responseTimeMeasured: avgResponseTimeMs !== null,
    avgHealthScore: avgHealth,
    avgComprehensiveScore: avgHealth
  };
}

async function handleStageTransfer() {
  if (!state.pages.length) return;
  const btn = document.getElementById('stageTransferBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Generating Secured Endpoint...';
  }

  try {
    const res = await fetch('/api/audit-transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'stage',
        baseUrl: getActiveBaseUrl(),
        pages: state.pages,
        summary: buildSummaryPayload(),
        suggestions: [],
        expiresInMinutes: Number(document.getElementById('transferTtlSelect')?.value || 1440),
        includeRawHtml: Boolean(document.getElementById('transferIncludeHtmlCheck')?.checked)
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || `HTTP ${res.status}`);

    state.stagedTransfer = {
      transfer: data.transfer,
      accessSecret: data.accessSecret,
      endpoints: data.endpoints
    };

    const box = document.getElementById('stagedResultBox');
    if (box) box.hidden = false;
    setText('stagedIdLabel', `Transfer ID: ${data.transfer.id}`);
    setText('stagedExpiresLabel', `Expires: ${new Date(data.transfer.expiresAt).toLocaleString()}`);
    setText('stagedSecretValue', data.accessSecret);
    renderTransferSnippet();
    refreshStagedTransfers();
    showToast(`Staged secured endpoint ${data.transfer.id}.`, 'success');
  } catch (err) {
    showToast(`Could not stage endpoint: ${err.message}`, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Stage Audit Package & Generate Secret';
    }
  }
}

function renderTransferSnippet() {
  const el = document.getElementById('transferSnippetCode');
  if (!el) return;
  const origin = window.location.origin;
  const fmt = state.pullFormat;
  const endpoint = state.stagedTransfer
    ? `${origin}${state.stagedTransfer.endpoints[fmt] || state.stagedTransfer.endpoints.json}`
    : `${origin}/api/audit-transfer/<transfer_id>?format=${fmt}`;
  const secret = state.stagedTransfer?.accessSecret || '<YOUR_AUDIT_SECRET>';

  if (state.codeLang === 'curl') {
    el.textContent = `curl -H "Authorization: Bearer ${secret}" \\\n  "${endpoint}"${fmt === 'zip' ? ' -o audit-bundle.zip' : ''}`;
  } else if (state.codeLang === 'node') {
    el.textContent = `const res = await fetch("${endpoint}", {\n  headers: { "Authorization": "Bearer ${secret}" }\n});\nconst data = await ${fmt === 'zip' ? 'res.arrayBuffer()' : fmt === 'csv' || fmt === 'llms' ? 'res.text()' : 'res.json()'};`;
  } else {
    el.textContent = `import requests\nres = requests.get("${endpoint}", headers={"Authorization": "Bearer ${secret}"})\n${fmt === 'zip' ? 'open("audit-bundle.zip", "wb").write(res.content)' : fmt === 'csv' || fmt === 'llms' ? 'print(res.text)' : 'print(res.json())'}`;
  }
}

async function handleTestLivePull() {
  if (!state.stagedTransfer) return;
  const out = document.getElementById('testPullOutput');
  if (!out) return;
  out.hidden = false;
  out.textContent = 'Verifying authenticated endpoint...';

  try {
    const endpoint = state.stagedTransfer.endpoints[state.pullFormat] || state.stagedTransfer.endpoints.json;
    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${state.stagedTransfer.accessSecret}` }
    });
    if (state.pullFormat === 'zip') {
      const blob = await res.blob();
      out.textContent = `HTTP ${res.status} · Binary ZIP received (${(blob.size / 1024).toFixed(1)} KB)`;
    } else {
      const text = await res.text();
      out.textContent = `HTTP ${res.status} · Response:\n${text.slice(0, 750)}${text.length > 750 ? '\n...' : ''}`;
    }
  } catch (err) {
    out.textContent = `Error: ${err.message}`;
  }
}

async function handleWebhookPush(e) {
  e.preventDefault();
  const targetUrl = document.getElementById('webhookUrlInput')?.value?.trim();
  const format = document.getElementById('webhookFormatSelect')?.value || 'json';
  const webhookSecret = document.getElementById('webhookSecretInput')?.value?.trim();
  const out = document.getElementById('webhookPushResult');
  const btn = document.getElementById('pushWebhookBtn');
  if (!targetUrl || !out) return;

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Dispatching Signed Payload...';
  }
  out.hidden = false;
  out.textContent = 'Sending outbound signed transfer...';

  try {
    const res = await fetch('/api/audit-transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'push',
        baseUrl: getActiveBaseUrl(),
        pages: state.pages,
        summary: buildSummaryPayload(),
        suggestions: [],
        targetUrl,
        webhookSecret: webhookSecret || undefined,
        format
      })
    });
    const data = await res.json();
    out.textContent = JSON.stringify(data.delivery || data, null, 2);
    refreshStagedTransfers();
  } catch (err) {
    out.textContent = `Webhook error: ${err.message}`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Send Audit Package Now';
    }
  }
}

async function refreshStagedTransfers() {
  const container = document.getElementById('stagedTransfersContainer');
  if (!container) return;

  try {
    const res = await fetch('/api/audit-transfer');
    const data = await res.json();
    const list = data.transfers || [];
    if (!list.length) {
      container.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: var(--text-secondary); font-size: 0.8125rem;">No active staged transfers yet.</div>';
      return;
    }

    container.innerHTML = `
      <table>
        <thead>
          <tr><th>Transfer ID</th><th>Domain</th><th class="text-right">Pages</th><th class="text-right">Score</th><th>Expires</th><th class="text-right">Action</th></tr>
        </thead>
        <tbody>
          ${list
            .map(
              (item) => `
              <tr>
                <td class="font-mono">${escapeHtml(item.id)}</td>
                <td class="truncate" style="max-width: 220px;">${escapeHtml(item.baseUrl)}</td>
                <td class="text-right tabular-nums">${item.pagesCount}</td>
                <td class="text-right tabular-nums">${item.avgHealthScore}/100</td>
                <td class="font-mono tabular-nums" style="font-size: 0.75rem;">${new Date(item.expiresAt).toLocaleString()}</td>
                <td class="text-right"><button type="button" class="btn btn-danger-ghost btn-sm" data-revoke-id="${escapeHtml(item.id)}">Revoke</button></td>
              </tr>
            `
            )
            .join('')}
        </tbody>
      </table>
    `;

    container.querySelectorAll('[data-revoke-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await fetch(`/api/audit-transfer/${encodeURIComponent(btn.dataset.revokeId)}`, { method: 'DELETE' });
        refreshStagedTransfers();
      });
    });
  } catch {
    container.innerHTML = '<div style="padding: 1.5rem; text-align: center; color: var(--text-secondary); font-size: 0.8125rem;">Server transfer API available when hosted on port 3000.</div>';
  }
}

// CI/CD Quality Gate & Unified Site Graph JSON-LD
async function handleRunCiGate(e) {
  e.preventDefault();
  const targetUrl = document.getElementById('ciTargetInput')?.value?.trim();
  const minHealthScore = Number(document.getElementById('ciMinScoreInput')?.value || 80);
  const maxCriticalIssues = Number(document.getElementById('ciMaxCriticalInput')?.value || 0);
  const requireCanonical = Boolean(document.getElementById('ciRequireCanonicalCheck')?.checked);
  const box = document.getElementById('ciGateResultBox');
  const btn = document.getElementById('runCiGateBtn');
  if (!box || !targetUrl) return;

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Running Staging Quality Gate...';
  }
  box.hidden = false;
  box.className = 'ci-result';
  box.textContent = 'Evaluating staging URLs against CI thresholds...';

  try {
    const res = await fetch('/api/crawl/ci-gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUrl, minHealthScore, maxCriticalIssues, requireCanonical, maxPages: 12 })
    });
    const data = await res.json();
    const passed = res.status === 200 && data.passed;
    box.className = `ci-result ${passed ? 'ci-pass' : 'ci-fail'}`;
    box.innerHTML = `
      <div style="font-weight: 600; margin-bottom: 0.375rem;">
        HTTP ${res.status} · Gate ${passed ? 'PASSED' : 'FAILED'}
      </div>
      <div class="font-mono" style="font-size: 0.75rem;">
        Pages Audited: ${data.summary?.pagesAudited || 0} · Avg Health: ${data.summary?.avgHealthScore || 0}/100 · Critical Issues: ${data.summary?.criticalIssuesCount || 0}
      </div>
      ${data.violations?.length ? `<div style="margin-top: 0.5rem; font-size: 0.75rem;">Violations: ${escapeHtml(data.violations.join('; '))}</div>` : ''}
    `;
  } catch (err) {
    box.className = 'ci-result ci-fail';
    box.textContent = `CI Gate unavailable: ${err.message}`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Run Live CI/CD Quality Gate';
    }
  }
}

function renderSiteGraphJson() {
  const baseUrl = getActiveBaseUrl();
  const host = (() => {
    try { return new URL(baseUrl).hostname; } catch { return 'site'; }
  })();

  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${baseUrl}/#organization`,
        name: host,
        url: baseUrl
      },
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        url: baseUrl,
        publisher: { '@id': `${baseUrl}/#organization` }
      },
      ...state.pages.map((p) => generateSchemaForPage(p, baseUrl))
    ]
  };

  setText('siteGraphJsonOutput', JSON.stringify(graph, null, 2));
}

// Direct Client Exports & Pure Vanilla JS Stored-ZIP Encoder
function handleExportJson() {
  const payload = {
    exportedAt: new Date().toISOString(),
    baseUrl: getActiveBaseUrl(),
    summary: buildSummaryPayload(),
    pages: state.pages
  };
  downloadTextFile(`site-audit-${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  logTerminal('[EXPORT] Exported audit JSON payload.', 'success');
}

function buildCsvString(pages) {
  const headers = ['URL', 'Title', 'Meta Description', 'Canonical URL', 'Page Type', 'Health Score', 'Word Count', 'Inlinks', 'Defects'];
  const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = pages.map((p) =>
    [
      csvEsc(p.url),
      csvEsc(p.title),
      csvEsc(p.metaDescription),
      csvEsc(p.canonicalUrl),
      csvEsc(p.pageType || 'WebPage'),
      p.comprehensiveScore || 0,
      p.wordCount || 0,
      p.inlinksCount || 0,
      p.issues?.length || 0
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

function handleExportCsv() {
  if (!state.pages.length) return;
  downloadTextFile(`site-intelligence-audit-${Date.now()}.csv`, buildCsvString(state.pages), 'text/csv;charset=utf-8');
  logTerminal('[EXPORT] Exported CSV audit report.', 'success');
}

function handleDownloadAuditZip() {
  if (!state.pages.length) return;
  const summaryPayload = buildSummaryPayload();
  const linkRows = ['Source URL,Target URL,Source Page Type'];
  const seenEdges = new Set();
  const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  state.pages.forEach((p) => {
    const normSrc = normalizeCrawlUrlClient(p.url) || p.url;
    (p.extractedLinks || []).forEach((t) => {
      const normTgt = normalizeCrawlUrlClient(t, normSrc) || t;
      if (!normTgt || normTgt === normSrc) return;
      const edgeKey = `${normSrc}\t${normTgt}`;
      if (seenEdges.has(edgeKey)) return;
      seenEdges.add(edgeKey);
      linkRows.push([csvEsc(normSrc), csvEsc(normTgt), csvEsc(p.pageType || 'WebPage')].join(','));
    });
  });

  const files = {
    'audit_report.csv': buildCsvString(state.pages),
    'link_graph.csv': linkRows.join('\n'),
    'crawl_summary.json': JSON.stringify(summaryPayload, null, 2),
    'ai_suggestions.json': JSON.stringify(state.crawlMeta?.suggestions || [], null, 2),
    'llms.txt': buildLlmsTxt(state.pages, getActiveBaseUrl(), false),
    'llms-full.txt': buildLlmsTxt(state.pages, getActiveBaseUrl(), true),
    'README.txt': `Site Intelligence Platform Audit Export\nGenerated: ${new Date().toISOString()}\nAudited Pages: ${summaryPayload.crawledPages} of ${summaryPayload.totalPages} (${summaryPayload.percent}% coverage)\nUnique Link Edges: ${seenEdges.size}\n`
  };
  const usedSchemaNames = new Set();
  state.pages.forEach((p) => {
    let baseName = slugFilename(p.url).replace(/\.html$/, '');
    if (usedSchemaNames.has(baseName)) {
      let idx = 2;
      while (usedSchemaNames.has(`${baseName}_${idx}`)) idx++;
      baseName = `${baseName}_${idx}`;
    }
    usedSchemaNames.add(baseName);
    files[`schemas/${baseName}.jsonld`] = JSON.stringify(p.schemaJson || {}, null, 2);
  });

  const blob = buildPureZipBlob(files);
  triggerBlobDownload(`site-intelligence-audit-${Date.now()}.zip`, blob);
  logTerminal('[ZIP] Created complete audit bundle ZIP in pure JavaScript.', 'success');
}

async function handleDownloadProjectZip() {
  const paths = ['index.html', 'styles.css', 'app.js', 'link_graph.js'];
  const files = {};

  for (const p of paths) {
    const res = await fetch(`/${p}`).catch(() => null);
    if (res && res.ok) {
      files[p] = await res.text();
    }
  }

  files['README.md'] = `# Site Intelligence Platform — Pure HTML, CSS & JS Edition\n\nZero build dependencies required.\n\n## Included Files\n- \`index.html\` — Multi-view semantic HTML5 application workspace\n- \`styles.css\` — Enterprise CSS3 stylesheet\n- \`app.js\` — DOMParser auditor, Auto-Fix HTML engine, SERP Canvas pixel meter, GEO/Time Machine, Stored-ZIP encoder, and API client\n- \`link_graph.js\` — HTML5 Canvas force-directed link graph physics engine\n\n## Run Locally\nOpen \`index.html\` directly or serve via any static server (e.g., \`python3 -m http.server 3000\`).\n`;

  const blob = buildPureZipBlob(files);
  triggerBlobDownload('site-intelligence-html-project.zip', blob);
  logTerminal('[EXPORT] Downloaded standalone HTML/CSS/JS project archive.', 'success');
  showToast('Downloaded site-intelligence-html-project.zip', 'success');
}

/**
 * Pure Vanilla JS Uncompressed Stored-ZIP Generator (RFC 1951 Store Method)
 * Generates valid PKZIP archives with CRC32 checksums and zero external libraries.
 */
function buildPureZipBlob(fileMap) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [name, content] of Object.entries(fileMap)) {
    const nameBytes = encoder.encode(name);
    const dataBytes = content instanceof Uint8Array ? content : encoder.encode(String(content));
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true);      // Store (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centralParts.length, true);
  ev.setUint16(10, centralParts.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
}

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Helpers
function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('open');
}

function closeAllModals() {
  document.querySelectorAll('.modal-overlay').forEach((m) => m.classList.remove('open'));
}

function showToast(msg, kind = 'success') {
  const el = document.getElementById('toastBanner');
  if (!el) return;
  el.textContent = msg;
  el.className = `toast-banner toast-${kind}`;
  el.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    el.hidden = true;
  }, 4000);
}

function copyToClipboard(text, confirmMsg) {
  navigator.clipboard?.writeText(text || '').then(() => {
    if (confirmMsg) showToast(confirmMsg, 'success');
  });
}

function downloadTextFile(filename, text, mime) {
  triggerBlobDownload(filename, new Blob([text], { type: mime }));
}

function triggerBlobDownload(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function shortPath(url) {
  try {
    const u = new URL(url);
    return u.pathname === '/' ? u.hostname : u.pathname;
  } catch {
    return url;
  }
}

function slugFilename(url) {
  try {
    const u = new URL(url);
    const clean = u.pathname.replace(/^\/|\/$/g, '');
    return clean ? `${clean.replace(/\//g, '_')}.html` : 'index.html';
  } catch {
    return 'page.html';
  }
}

function logTerminal(msg, type = 'info') {
  const consoleEl = document.getElementById('terminalConsole');
  if (!consoleEl) return;
  const line = document.createElement('div');
  line.className = `terminal-line terminal-${type}`;
  line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
  consoleEl.appendChild(line);
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function setWidth(id, w) {
  const el = document.getElementById(id);
  if (el) el.style.width = w;
}

function safeHttpUrl(url) {
  try {
    const parsed = new URL(String(url || ''));
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return escapeHtml(parsed.href);
    }
  } catch {}
  return '#';
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Executive Audit Dossier (.html / Print PDF)
function buildExecutiveDossierHtmlClient() {
  const org = document.getElementById('execOrgInput')?.value?.trim() || 'Site Intelligence Platform';
  const baseUrl = getActiveBaseUrl();
  const client = document.getElementById('execClientInput')?.value?.trim() || baseUrl.replace(/^https?:\/\//, '');
  const author = document.getElementById('execAuthorInput')?.value?.trim() || 'Technical SEO Lead';
  const summary = buildSummaryPayload();
  const lic = getStoredHtmlLicense();
  const licLabel = lic
    ? `1-Year Non-Exclusive License (${lic.totalSeats} Seat${lic.totalSeats === 1 ? '' : 's'}) · Key: ${lic.licenseKey}`
    : '1-Year Non-Exclusive Single-Seat License ($240/yr)';

  const issueGroups = new Map();
  state.pages.forEach((p) => {
    (p.issues || []).forEach((iss) => {
      const cur = issueGroups.get(iss.code) || { code: iss.code, type: iss.type, count: 0, rec: iss.recommendation };
      cur.count += 1;
      issueGroups.set(iss.code, cur);
    });
  });
  const topFindings = Array.from(issueGroups.values()).sort((a, b) => b.count - a.count).slice(0, 12);

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Executive Dossier — ${escapeHtml(client)}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#0f172a;margin:0;background:#fff;line-height:1.5}
  .wrap{max-width:940px;margin:0 auto;padding:36px 28px}
  header{border-bottom:2px solid #0f172a;padding-bottom:16px;margin-bottom:24px;display:flex;justify-content:space-between;align-items:flex-end;gap:16px}
  h1{font-size:24px;margin:4px 0}
  .kicker{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#1a73e8;font-weight:700}
  .meta{font-size:12px;color:#475569}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:24px}
  .card{border:1px solid #dadce0;border-radius:8px;padding:12px;background:#f8fafd}
  .card-lbl{font-size:11px;color:#5f6368;text-transform:uppercase}
  .card-val{font-size:20px;font-weight:700;margin-top:4px;font-variant-numeric:tabular-nums}
  table{width:100%;border-collapse:collapse;font-size:12px;margin-bottom:24px}
  th,td{padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:left}
  th{background:#f8fafd;font-size:11px;color:#5f6368;text-transform:uppercase}
  .num{text-align:right;font-family:ui-monospace,monospace}
  footer{border-top:1px solid #e2e8f0;padding-top:12px;font-size:11px;color:#5f6368;display:flex;justify-content:space-between}
  @media print{.no-print{display:none}}
</style></head><body><div class="wrap">
<header><div><div class="kicker">${escapeHtml(org)} · Executive Dossier</div><h1>${escapeHtml(client)}</h1><div class="meta">Target: ${escapeHtml(baseUrl)} · Prepared by ${escapeHtml(author)} · ${new Date().toLocaleDateString()}</div></div><button class="no-print" onclick="window.print()" style="padding:8px 14px;background:#1a73e8;color:#fff;border:none;border-radius:6px;font-weight:600;cursor:pointer">Print / PDF</button></header>
<div class="grid">
  <div class="card"><div class="card-lbl">Health Score</div><div class="card-val">${summary.avgComprehensiveScore}/100</div></div>
  <div class="card"><div class="card-lbl">Coverage</div><div class="card-val">${summary.percent}%</div></div>
  <div class="card"><div class="card-lbl">Audited URLs</div><div class="card-val">${summary.crawledPages}/${summary.totalPages}</div></div>
  <div class="card"><div class="card-lbl">Crit / Warn</div><div class="card-val">${summary.criticalIssuesCount} / ${summary.warningIssuesCount}</div></div>
</div>
<h2>Prioritized Remediation Roadmap</h2>
<table><thead><tr><th>Severity</th><th>Code</th><th class="num">Affected</th><th>Recommendation</th></tr></thead><tbody>
${topFindings.length ? topFindings.map((f) => `<tr><td>${escapeHtml(f.type.toUpperCase())}</td><td><code>${escapeHtml(f.code)}</code></td><td class="num">${f.count}</td><td>${escapeHtml(f.rec)}</td></tr>`).join('') : '<tr><td colspan="4">Zero open defects detected.</td></tr>'}
</tbody></table>
<h2>Audited URL Inventory</h2>
<table><thead><tr><th>URL</th><th>Page Type</th><th class="num">Score</th><th class="num">Inlinks</th></tr></thead><tbody>
${state.pages.slice(0, 30).map((p) => `<tr><td>${escapeHtml(p.url)}</td><td>${escapeHtml(p.pageType || 'WebPage')}</td><td class="num">${p.comprehensiveScore || 0}/100</td><td class="num">${p.inlinksCount || 0}</td></tr>`).join('')}
</tbody></table>
<footer><span>${escapeHtml(org)}</span><span>${escapeHtml(licLabel)}</span></footer>
</div></body></html>`;
}

function handleExportExecutiveDossier(openPrint) {
  if (!state.pages.length) {
    showToast('Run or load a site crawl before generating the executive dossier.', 'error');
    return;
  }
  const html = buildExecutiveDossierHtmlClient();
  if (openPrint) {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    iframe.src = url;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {}
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(url);
      }, 4000);
    };
    document.body.appendChild(iframe);
  } else {
    downloadTextFile(`executive-dossier-${Date.now()}.html`, html, 'text/html;charset=utf-8');
    showToast('Downloaded white-label Executive Dossier (.html).', 'success');
  }
}

// 1-Year Single-Seat Non-Exclusive License Storage & Seat Fold-In
const HTML_LICENSE_KEY = 'site_intel_html_1yr_license_v1';

function getStoredHtmlLicense() {
  try {
    const raw = localStorage.getItem(HTML_LICENSE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function renderHtmlLicenseState() {
  const lic = getStoredHtmlLicense();
  const statusEl = document.getElementById('htmlLicenseStatusText');
  const keyEl = document.getElementById('htmlLicenseKeyText');
  const seatsEl = document.getElementById('htmlLicenseSeatsText');
  if (!statusEl || !keyEl || !seatsEl) return;

  if (!lic) {
    statusEl.textContent = 'Trial Mode';
    keyEl.textContent = 'No annual key issued';
    seatsEl.textContent = '1 Seat ($240/yr)';
    return;
  }
  const daysLeft = Math.max(1, Math.ceil((new Date(lic.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
  statusEl.textContent = `Active · ${daysLeft}d left`;
  keyEl.textContent = `${lic.licenseKey} (${lic.email})`;
  seatsEl.textContent = `${lic.totalSeats} Seat${lic.totalSeats === 1 ? '' : 's'} ($${lic.annualTotal}/yr)`;
}

async function handleHtmlSeatFoldSubmit(e) {
  e.preventDefault();
  const email = document.getElementById('htmlLicenseEmailInput')?.value?.trim();
  const extraSeats = Math.max(0, Math.min(50, Number(document.getElementById('htmlExtraSeatsInput')?.value || 0)));
  const assignees = (document.getElementById('htmlSeatAssigneesInput')?.value || '')
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.includes('@'));
  const autoFold = Boolean(document.getElementById('htmlAutoFoldCheck')?.checked);
  const out = document.getElementById('htmlLicenseResultBox');

  if (!email) return;
  const totalSeats = 1 + (autoFold ? extraSeats : 0);
  const annualTotal = 240 + (autoFold ? extraSeats * 90 : 0);
  const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const existing = getStoredHtmlLicense();
  const licenseKey = existing?.licenseKey || `SIP-1Y-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  let serverMsg = 'Saved locally.';
  if (extraSeats > 0) {
    try {
      const res = await fetch('/api/license/seat-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestedByEmail: email,
          organizationName: document.getElementById('execOrgInput')?.value?.trim() || 'Standalone HTML Edition',
          extraSeatsRequested: extraSeats,
          assigneeEmails: assignees,
          autoFold
        })
      });
      const data = await res.json();
      if (data?.message) serverMsg = data.message;
    } catch {}
  }

  const record = {
    licenseKey,
    email,
    scope: 'nonexclusive',
    termDays: 365,
    includedSeats: 1,
    extraSeats: autoFold ? extraSeats : 0,
    totalSeats,
    annualTotal,
    assignees,
    expiresAt,
    updatedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(HTML_LICENSE_KEY, JSON.stringify(record));
  } catch {}

  renderHtmlLicenseState();
  if (out) {
    out.hidden = false;
    out.textContent = `${serverMsg}\n\n${JSON.stringify(record, null, 2)}`;
  }
  showToast(`1-Year License updated (${totalSeats} seat${totalSeats === 1 ? '' : 's'} · $${annualTotal}/yr).`, 'success');
}

function handleDownloadHtmlLicenseCert() {
  const lic = getStoredHtmlLicense() || {
    licenseKey: 'TRIAL-UNLICENSED',
    scope: 'nonexclusive',
    termDays: 365,
    includedSeats: 1,
    extraSeats: 0,
    baseAnnualPriceUsd: 240,
    extraSeatRateUsd: 90
  };
  downloadTextFile(`site-intel-license-${lic.licenseKey}.json`, JSON.stringify(lic, null, 2), 'application/json;charset=utf-8');
}

// Competitor Gap & Redirect Chain Benchmark
async function handleRunHtmlCompare(e) {
  e.preventDefault();
  const targetUrl = document.getElementById('htmlCompareTargetInput')?.value?.trim();
  const compUrl = document.getElementById('htmlCompareCompInput')?.value?.trim();
  const out = document.getElementById('htmlCompareOutput');
  const btn = document.getElementById('htmlRunCompareBtn');
  if (!targetUrl || !out) return;

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Analyzing Live URLs...';
  }
  out.hidden = false;
  out.innerHTML = '<div style="padding: 1rem; font-size: 0.8125rem;">Probing live headers, redirect hops &amp; schemas...</div>';

  try {
    const res = await fetch('/api/crawl/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetUrl,
        competitorUrls: compUrl ? [compUrl] : []
      })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || `HTTP ${res.status}`);

    const rows = [data.target, ...(data.competitors || [])];
    out.innerHTML = `
      <table>
        <thead>
          <tr><th>Role &amp; URL</th><th class="text-right">Status</th><th class="text-right">Hops</th><th class="text-right">Latency</th><th class="text-right">Words</th><th>Schemas</th></tr>
        </thead>
        <tbody>
          ${rows.map((r, i) => `
            <tr>
              <td class="url-cell">${i === 0 ? 'Target' : `Competitor ${i}`}: ${escapeHtml(r.finalUrl)}</td>
              <td class="text-right tabular-nums">${r.statusCode}</td>
              <td class="text-right tabular-nums">${(r.redirectHops || []).length}</td>
              <td class="text-right tabular-nums">${r.responseTimeMs} ms</td>
              <td class="text-right tabular-nums">${r.wordCount}</td>
              <td class="font-mono" style="font-size:0.75rem;">${escapeHtml((r.schemaTypes || []).join(', ') || 'None')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    out.innerHTML = `<div style="padding: 1rem; color: var(--accent-red); font-size: 0.8125rem;">Error: ${escapeHtml(err.message)}</div>`;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Run Benchmark & Redirect Check';
    }
  }
}

