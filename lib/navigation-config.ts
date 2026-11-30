import { AppTabType } from '@/types/site-intelligence';

export type SideMenuDomainId = 'seo' | 'graph' | 'ai' | 'engineering' | 'data' | 'relay';

export interface TertiaryNavItem {
  id: string;
  label: string;
  description?: string;
}

export interface SideToolNavMeta {
  id: AppTabType;
  domain: SideMenuDomainId;
  domainLabel: string;
  title: string;
  shortTitle: string;
  tertiaryItems: TertiaryNavItem[];
}

export const SIDE_DOMAINS: Array<{ id: SideMenuDomainId; name: string }> = [
  { id: 'seo', name: 'SEO & Audit' },
  { id: 'graph', name: 'Link Graph' },
  { id: 'ai', name: 'AI & Semantics' },
  { id: 'engineering', name: 'Engineering' },
  { id: 'data', name: 'Data & Schemas' },
  { id: 'relay', name: 'Relay & Logs' },
];

export const SIDE_TOOL_NAV_MAP: Record<AppTabType, SideToolNavMeta> = {
  dashboard: {
    id: 'dashboard',
    domain: 'seo',
    domainLabel: 'SEO & Audit',
    title: 'Dashboard & Crawl',
    shortTitle: 'Dashboard',
    tertiaryItems: [
      { id: 'overview', label: 'Fix All & Summary', description: 'One-button remediation & executive telemetry' },
      { id: 'priority', label: 'Priority Pages', description: 'Lowest health pages requiring attention' },
      { id: 'improved', label: 'Repair Lift', description: 'Pages improved by automated HTML fixes' },
      { id: 'advisories', label: 'Structural Advisories', description: 'HTTP errors, orphan URLs & thin copy' },
      { id: 'crawl-options', label: 'Crawl Options', description: 'Sitemap rules, crawler threads & exports' },
    ],
  },
  results: {
    id: 'results',
    domain: 'seo',
    domainLabel: 'SEO & Audit',
    title: 'Site Audit & Pages',
    shortTitle: 'Pages',
    tertiaryItems: [
      { id: 'ALL', label: 'All Pages' },
      { id: 'ISSUES_ONLY', label: 'With Defects' },
      { id: 'CLEAN_ONLY', label: 'Flawless Pages' },
      { id: 'Schema', label: 'Missing Schema' },
      { id: 'AEO/GEO', label: 'AEO / GEO' },
      { id: 'Accessibility', label: 'Accessibility' },
    ],
  },
  fixall: {
    id: 'fixall',
    domain: 'seo',
    domainLabel: 'SEO & Audit',
    title: 'Auto-Fix All Engine',
    shortTitle: 'Fix All',
    tertiaryItems: [
      { id: 'all', label: 'All Defects' },
      { id: 'title', label: 'Title & Meta' },
      { id: 'headings', label: 'H1 & Headings' },
      { id: 'alt', label: 'Image Alt Tags' },
      { id: 'canonical', label: 'Canonicals & Schema' },
    ],
  },
  'geo-diff': {
    id: 'geo-diff',
    domain: 'seo',
    domainLabel: 'SEO & Audit',
    title: 'AI Search & Crawl Diff',
    shortTitle: 'GEO & Diff',
    tertiaryItems: [
      { id: 'geo', label: 'AI Search & llms.txt' },
      { id: 'diff', label: 'Crawl Time Machine' },
    ],
  },
  executive: {
    id: 'executive',
    domain: 'seo',
    domainLabel: 'SEO & Audit',
    title: 'Executive Suite & License',
    shortTitle: 'Executive',
    tertiaryItems: [
      { id: 'reports', label: 'Executive Dossiers' },
      { id: 'watchlist', label: 'Site Watchlist' },
      { id: 'compare', label: 'Competitor & Redirect Lab' },
      { id: 'license', label: '1-Yr Seat License' },
    ],
  },
  graph: {
    id: 'graph',
    domain: 'graph',
    domainLabel: 'Link Graph',
    title: 'Internal Link Graph',
    shortTitle: 'Link Graph',
    tertiaryItems: [
      { id: 'split', label: 'Split Inspector' },
      { id: 'expanded', label: 'Expanded Canvas' },
      { id: 'fullscreen', label: 'Fullscreen Graph' },
    ],
  },
  heatmap: {
    id: 'heatmap',
    domain: 'graph',
    domainLabel: 'Link Graph',
    title: 'SEO Heatmap Matrix',
    shortTitle: 'Heatmap',
    tertiaryItems: [
      { id: 'matrix', label: 'Matrix Grid' },
      { id: 'tree', label: 'Path Tree' },
      { id: 'critical', label: 'Critical Hotspots' },
      { id: 'content', label: 'Content & Tags' },
      { id: 'links', label: 'Link Equity' },
    ],
  },
  ai: {
    id: 'ai',
    domain: 'ai',
    domainLabel: 'AI & Semantics',
    title: 'AI Link Optimizer',
    shortTitle: 'AI Optimizer',
    tertiaryItems: [
      { id: 'ALL', label: 'All Topic Clusters' },
      { id: 'HIGH', label: 'High Relevance (80%+)' },
    ],
  },
  copilot: {
    id: 'copilot',
    domain: 'ai',
    domainLabel: 'AI & Semantics',
    title: 'SuperAdmin AI Copilot',
    shortTitle: 'AI Copilot',
    tertiaryItems: [
      { id: 'launch', label: 'Copilot Workspace' },
    ],
  },
  codebase: {
    id: 'codebase',
    domain: 'engineering',
    domainLabel: 'Engineering',
    title: 'Codebase IDE & Editor',
    shortTitle: 'Codebase IDE',
    tertiaryItems: [
      { id: 'split', label: 'Split Code & Preview' },
      { id: 'code', label: 'Code Editor' },
      { id: 'preview', label: 'Live Preview' },
    ],
  },
  cicd: {
    id: 'cicd',
    domain: 'engineering',
    domainLabel: 'Engineering',
    title: 'CI/CD Pipeline',
    shortTitle: 'CI/CD',
    tertiaryItems: [
      { id: 'all', label: 'Pipeline & Gate' },
      { id: 'pipeline', label: 'Deployment Commits' },
      { id: 'gate', label: 'Live CI Quality Gate' },
    ],
  },
  orchestrator: {
    id: 'orchestrator',
    domain: 'engineering',
    domainLabel: 'Engineering',
    title: 'ACE Orchestrator',
    shortTitle: 'Orchestrator',
    tertiaryItems: [
      { id: 'all', label: 'All Dual-Bus Events' },
      { id: 'southbound', label: 'Southbound Directives' },
      { id: 'northbound', label: 'Northbound Telemetry' },
    ],
  },
  architecture: {
    id: 'architecture',
    domain: 'engineering',
    domainLabel: 'Engineering',
    title: 'System Architecture',
    shortTitle: 'Architecture',
    tertiaryItems: [
      { id: 'ALL', label: 'All Modules' },
      { id: 'backend', label: 'Backend' },
      { id: 'modules', label: 'Modules' },
      { id: 'routes', label: 'API Routes' },
      { id: 'frontend', label: 'Frontend' },
      { id: 'components', label: 'Components' },
    ],
  },
  payloads: {
    id: 'payloads',
    domain: 'data',
    domainLabel: 'Data & Schemas',
    title: 'JSON Engine & Ingest',
    shortTitle: 'JSON Engine',
    tertiaryItems: [
      { id: 'ingest', label: 'Payload Ingest' },
      { id: 'generate', label: 'Schema Generator' },
    ],
  },
  transfer: {
    id: 'transfer',
    domain: 'data',
    domainLabel: 'Data & Schemas',
    title: 'Data Transfer & API Hub',
    shortTitle: 'Data Transfer',
    tertiaryItems: [
      { id: 'all', label: 'All Transfer Channels' },
      { id: 'pull', label: 'Secured Pull API' },
      { id: 'push', label: 'Outbound Webhook' },
      { id: 'staged', label: 'Active Endpoints' },
    ],
  },
  logs: {
    id: 'logs',
    domain: 'relay',
    domainLabel: 'Relay & Logs',
    title: 'Live Crawl Terminal',
    shortTitle: 'Terminal',
    tertiaryItems: [
      { id: 'ALL', label: 'All Events' },
      { id: 'INFO', label: 'Info' },
      { id: 'SUCCESS', label: 'Success' },
      { id: 'WARN', label: 'Warnings' },
      { id: 'ERROR', label: 'Errors' },
    ],
  },
};

export function getSideToolMeta(tab: AppTabType): SideToolNavMeta {
  return SIDE_TOOL_NAV_MAP[tab] || SIDE_TOOL_NAV_MAP.dashboard;
}

export function getTertiaryItemsForTab(tab: AppTabType): TertiaryNavItem[] {
  return getSideToolMeta(tab).tertiaryItems;
}

export function getDefaultTertiaryTab(tab: AppTabType): string {
  return getTertiaryItemsForTab(tab)[0]?.id || 'default';
}
