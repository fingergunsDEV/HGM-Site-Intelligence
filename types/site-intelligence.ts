export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS' | 'DEBUG';

export interface LogMessage {
  id: string;
  timestamp: string;
  level: LogLevel;
  message: string;
  url?: string;
  module?: string;
}

export type PageType = 
  | 'TechArticle'
  | 'LocalBusiness'
  | 'Product'
  | 'FAQPage'
  | 'Service'
  | 'AboutPage'
  | 'ContactPage'
  | 'WebPage'
  | 'Organization'
  | 'CollectionPage';

export type IssueCategory = 
  | 'SEO' 
  | 'Schema' 
  | 'Performance' 
  | 'Accessibility' 
  | 'Links' 
  | 'AEO/GEO' 
  | 'Local SEO' 
  | 'Core Web Vitals' 
  | 'Information Gain';

export interface AuditIssue {
  id: string;
  type: 'critical' | 'warning' | 'notice';
  code: string;
  message: string;
  category: IssueCategory;
  recommendation: string;
}

export interface LinkEdge {
  source: string;
  target: string;
  anchorText: string;
  isInternal: boolean;
  isNofollow: boolean;
}

export interface AISuggestion {
  id: string;
  sourceUrl: string;
  targetUrl: string;
  suggestedAnchor: string;
  relevanceScore: number;
  reasoning: string;
  topicCluster: string;
}

export interface PageMetadata {
  url: string;
  title: string;
  metaDescription: string;
  canonicalUrl: string;
  h1: string[];
  h2: string[];
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogUrl?: string;
  ogType?: string;
  twitterCard?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  viewport?: string;
  charset?: string;
  duplicateTagsCount?: number;
  wordCount: number;
  statusCode: number;
  loadTimeMs: number;
  pageType: PageType;
  inlinksCount: number;
  outlinksCount: number;
  schemaValid: boolean;
  schemaJson: Record<string, any>;
  issues: AuditIssue[];
  extractedLinks: string[];
  imagesWithoutAlt: number;
  totalImages: number;
  rawHtml?: string;
  htmlSizeBytes?: number;
  isLiveFetched?: boolean;
  lastFetchedAt?: string;
  // Comprehensive Unified Audit Scores (0 - 100)
  comprehensiveScore?: number;
  scoreGrade?: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  seoScore?: number;
  schemaScore?: number;
  aeoScore?: number;
  localMapPackScore?: number;
  // AEO/GEO & Local Map Pack Boolean Signals
  hasFaqSchema?: boolean;
  hasEntitySameAs?: boolean;
  hasLocalBusinessSchema?: boolean;
  hasGeoCoordinates?: boolean;
  hasNapPhone?: boolean;
  hasGoogleMapsLink?: boolean;
  // Deep Audits & Core Web Vitals Insights
  domNodesCount?: number;
  imagesMissingDimensions?: number;
  renderBlockingScriptsCount?: number;
  genericAnchorCount?: number;
  hasBreadcrumbsSchema?: boolean;
  hasAggregateRating?: boolean;
  informationGainScore?: number;
  citationProbabilityScore?: number;
  healthScore?: number;
  topEntities?: string[];
  keyTopics?: string[];
  headingHierarchyValid?: boolean;
  canonicalStatus?: 'MATCH' | 'MISMATCH' | 'CROSS_DOMAIN' | 'MISSING';
  language?: string;
  hasExistingSchema?: boolean;
  contentImagesWithoutAlt?: number;
  templateImagesWithoutAlt?: number;
}

export interface CrawlConfig {
  sitemap: string;
  html_dir?: string;
  output_dir: string;
  base_url: string;
  delay: number;
  concurrency: number;
  cache_dir: string;
  no_fetch: boolean;
  no_cache: boolean;
  // Module toggles
  audit: boolean;
  link_graph: boolean;
  ai_suggest: boolean;
  schema_fix: boolean;
  // Advanced
  max_pages: number;
  user_agent: string;
  url_filter_regex?: string;
  exclude_paths?: string;
  obey_robots: boolean;
  timeout_seconds: number;
}

export interface CrawlSummary {
  taskId: string;
  status: 'idle' | 'running' | 'paused' | 'done' | 'error';
  totalPages: number;
  crawledPages: number;
  percent: number;
  currentUrl?: string;
  startTime?: number;
  endTime?: number;
  elapsedSeconds: number;
  criticalIssuesCount: number;
  warningIssuesCount: number;
  noticeIssuesCount: number;
  totalLinksFound: number;
  schemasGeneratedCount: number;
  aiSuggestionsCount: number;
  avgResponseTimeMs: number | null;
  responseTimeMeasured?: boolean;
  coveragePercent?: number;
  existingSchemasCount?: number;
  // Category Breakdown Insights
  aeoIssuesCount?: number;
  localSeoIssuesCount?: number;
  cwvIssuesCount?: number;
  infoGainIssuesCount?: number;
  avgHealthScore?: number;
  avgAeoScore?: number;
  avgLocalScore?: number;
  avgComprehensiveScore?: number;
  avgSeoScore?: number;
  avgSchemaScore?: number;
}

export type AppTabType = 
  | 'dashboard' 
  | 'results' 
  | 'executive'
  | 'orchestrator'
  | 'cicd'
  | 'payloads'
  | 'transfer'
  | 'geo-diff'
  | 'codebase' 
  | 'graph' 
  | 'heatmap' 
  | 'ai' 
  | 'architecture'
  | 'fixall'
  | 'logs'
  | 'copilot'
  | 'google';

export interface CrawlSnapshotPage {
  url: string;
  statusCode: number;
  title: string;
  metaDescription: string;
  canonicalUrl: string;
  h1: string[];
  wordCount: number;
  inlinksCount: number;
  issuesCount: number;
  criticalCount: number;
  healthScore: number;
  schemaValid: boolean;
}

export interface CrawlSnapshot {
  id: string;
  label: string;
  baseUrl: string;
  createdAt: string;
  totalPages: number;
  avgHealthScore: number;
  criticalIssuesCount: number;
  warningIssuesCount: number;
  pages: CrawlSnapshotPage[];
}

export interface PageDiffChange {
  url: string;
  changeType: 'added' | 'removed' | 'regressed' | 'improved' | 'modified' | 'unchanged';
  deltas: string[];
  before?: CrawlSnapshotPage;
  after?: CrawlSnapshotPage;
}

export interface CrawlDiffResult {
  baselineLabel: string;
  currentLabel: string;
  healthScoreDelta: number;
  criticalIssuesDelta: number;
  pagesCountDelta: number;
  addedCount: number;
  removedCount: number;
  regressedCount: number;
  improvedCount: number;
  changes: PageDiffChange[];
}

export interface CodebaseItem {
  id: string;
  name: string;
  path: string;
  type: 'file' | 'directory';
  extension?: string;
  content?: string;
  size?: number;
  lastModified?: string;
  parentId?: string | null;
  pageAudit?: PageMetadata;
}

export interface SmtpSendResult {
  success: boolean;
  message: string;
  messageId?: string;
  accepted?: string[];
  rejected?: string[];
  details?: string;
}

