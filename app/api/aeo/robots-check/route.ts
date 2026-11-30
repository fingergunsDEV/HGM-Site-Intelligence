import { NextRequest, NextResponse } from 'next/server';
import { validateExternalUrl } from '@/lib/url-security';

interface BotDirective {
  bot: string;
  vendor: string;
  purpose: string;
  status: 'allowed' | 'blocked' | 'partial';
  matchedRules: string[];
}

const AI_BOTS: { bot: string; vendor: string; purpose: string }[] = [
  { bot: 'GPTBot', vendor: 'OpenAI', purpose: 'Model training & ChatGPT retrieval' },
  { bot: 'OAI-SearchBot', vendor: 'OpenAI', purpose: 'ChatGPT Search indexing & citations' },
  { bot: 'ChatGPT-User', vendor: 'OpenAI', purpose: 'Live user browsing citations' },
  { bot: 'ClaudeBot', vendor: 'Anthropic', purpose: 'Claude search & training crawler' },
  { bot: 'PerplexityBot', vendor: 'Perplexity', purpose: 'Answer engine citations & index' },
  { bot: 'Google-Extended', vendor: 'Google', purpose: 'Gemini / AI Overviews grounding control' },
  { bot: 'CCBot', vendor: 'Common Crawl', purpose: 'Open web training dataset' }
];

function parseRobotsForBots(robotsText: string): BotDirective[] {
  const lines = robotsText.split(/\r?\n/).map((l) => l.split('#')[0].trim()).filter(Boolean);
  const groups = new Map<string, { allow: string[]; disallow: string[] }>();
  let currentAgents: string[] = [];

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === 'user-agent') {
      const agent = value.toLowerCase();
      currentAgents = [agent];
      if (!groups.has(agent)) groups.set(agent, { allow: [], disallow: [] });
    } else if (directive === 'disallow' && currentAgents.length) {
      for (const ag of currentAgents) {
        groups.get(ag)?.disallow.push(value);
      }
    } else if (directive === 'allow' && currentAgents.length) {
      for (const ag of currentAgents) {
        groups.get(ag)?.allow.push(value);
      }
    }
  }

  const wildcardRules = groups.get('*') || { allow: [], disallow: [] };

  return AI_BOTS.map(({ bot, vendor, purpose }) => {
    const specific = groups.get(bot.toLowerCase());
    const active = specific || wildcardRules;
    const matchedRules: string[] = [
      ...active.disallow.map((d) => `Disallow: ${d || '(empty)'}`),
      ...active.allow.map((a) => `Allow: ${a}`)
    ];

    const blocksAll = active.disallow.some((d) => d === '/');
    const hasPartialBlock = active.disallow.some((d) => d && d !== '/');

    let status: BotDirective['status'] = 'allowed';
    if (blocksAll && !active.allow.some((a) => a === '/')) {
      status = 'blocked';
    } else if (hasPartialBlock) {
      status = 'partial';
    }

    return {
      bot,
      vendor,
      purpose,
      status,
      matchedRules: matchedRules.length ? matchedRules : ['No explicit restrictions (Default Allow)']
    };
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { baseUrl?: string };
    const check = await validateExternalUrl(body.baseUrl || '', { allowHttp: true });
    if (!check.valid || !check.url) {
      return NextResponse.json({ success: false, error: check.error || 'Invalid baseUrl' }, { status: 400 });
    }

    const robotsUrl = `${check.url.origin}/robots.txt`;
    const res = await fetch(robotsUrl, {
      headers: { 'User-Agent': 'SiteIntelligenceBot/2.1' },
      signal: AbortSignal.timeout(8000)
    });

    if (!res.ok) {
      return NextResponse.json({
        success: true,
        robotsUrl,
        found: false,
        statusCode: res.status,
        rawText: '',
        directives: parseRobotsForBots('')
      });
    }

    const rawText = await res.text();
    return NextResponse.json({
      success: true,
      robotsUrl,
      found: true,
      statusCode: res.status,
      rawText: rawText.slice(0, 8000),
      directives: parseRobotsForBots(rawText)
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to inspect robots.txt';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
