export type DeskState = 'morning' | 'afternoon' | 'night';
export type MatchOutcome = 'win' | 'draw' | 'loss';

export interface DeskMeta {
  label: string;
  window: string;
  folio: string;
  sampleTime: string;
}

export const DESK_STATES: Record<DeskState, DeskMeta> = {
  morning: {
    label: 'Morning coffee & margin notes',
    window: '05:00–11:59 IST',
    folio: 'Edition I · Morning',
    sampleTime: '08:30 IST',
  },
  afternoon: {
    label: 'Afternoon deep work',
    window: '12:00–18:59 IST',
    folio: 'Edition II · Afternoon',
    sampleTime: '15:53 IST',
  },
  night: {
    label: 'Late-night reading',
    window: '19:00–04:59 IST',
    folio: 'Edition III · Night',
    sampleTime: '23:15 IST',
  },
};

export interface MatchMeta {
  label: string;
  score: string;
  note: string;
}

export const MATCH_PRESETS: Record<MatchOutcome, MatchMeta> = {
  win: {
    label: 'Win',
    score: 'Arsenal 3–0 Coventry',
    note: 'Three points quietly logged in the margins.',
  },
  draw: {
    label: 'Draw',
    score: 'Arsenal 1–1 Opponent',
    note: 'Points shared; margins left intact.',
  },
  loss: {
    label: 'Loss',
    score: 'Arsenal 0–1 Opponent',
    note: 'Currently refactoring in silence.',
  },
};

export interface GuestbookEntry {
  note: string;
  author: string;
  date: string;
  link?: string;
}

export function sanitizeGuestbookText(raw: string, maxLen: number): string {
  const cleaned = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[`*_~|<>\\]/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length > maxLen) {
    return `${cleaned.slice(0, maxLen - 1).replace(/[ .,;:]+$/, '')}…`;
  }
  return cleaned;
}

export function sanitizeGuestbookUrl(raw: string): string | undefined {
  const candidate = raw.trim();
  if (!candidate) return undefined;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return parsed.toString().replace(/\)/g, '%29').replace(/\(/g, '%28');
  } catch {
    return undefined;
  }
}

export function formatGuestbookMarkdown(entry: GuestbookEntry): string {
  const safeNote = sanitizeGuestbookText(entry.note, 120);
  const safeAuthor = sanitizeGuestbookText(entry.author, 32) || 'anonymous';
  const safeLink = entry.link ? sanitizeGuestbookUrl(entry.link) : undefined;
  if (safeLink) {
    return `- “${safeNote}” ([link](${safeLink})) — *${safeAuthor}*, ${entry.date}`;
  }
  return `- “${safeNote}” — *${safeAuthor}*, ${entry.date}`;
}

export function applyGuestbookToReadme(
  baseReadme: string,
  entries: GuestbookEntry[]
): string {
  const blockBody =
    entries.length > 0
      ? entries.map(formatGuestbookMarkdown).join('\n')
      : '- *The&nbsp;margin is open&nbsp;— leave the&nbsp;first note or book&nbsp;recommendation.*';
  return baseReadme.replace(
    /(<!-- GUESTBOOK:START -->)[\s\S]*?(<!-- GUESTBOOK:END -->)/,
    `$1\n${blockBody}\n$2`
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface RagLine {
  text: string;
  tracking: number;
  space: number;
  pct: number;
}

function estimateSerifWordWidth(word: string, em = 15.5): number {
  let total = 0;
  for (const ch of word) {
    if ("iIljtfr.,;:'!|".includes(ch)) total += 0.31;
    else if ('()[]{}/\\-'.includes(ch)) total += 0.37;
    else if ('mwWM'.includes(ch)) total += 0.88;
    else if ('QGODHNUMCR'.includes(ch)) total += 0.76;
    else if (/[A-Z]/.test(ch)) total += 0.67;
    else if (/[0-9]/.test(ch)) total += 0.56;
    else if (ch === '—' || ch === '–') total += 0.92;
    else if (ch === '…') total += 0.88;
    else if ('abcdeghknopqsuvxyz'.includes(ch)) total += 0.53;
    else total += 0.54;
  }
  return total * em;
}

const NEVER_END = /^(a|an|the|this|these|those|every|each|no|mr\.?|mrs\.?|ms\.?|dr\.?|st\.?|pp?\.|fig\.)$/;
const RARE_END = /^(of|to|in|on|at|by|for|with|from|into|onto|upon|about|over|under|than|via|per|like|my|your|his|her|its|our|their)$/;
const AVOID_END = /^(and|or|but|nor|as|if|so|i|we|you|he|she|it|they|is|am|are|was|were|be|been|not|very|more|most|such)$/;

function ragLines(
  text: string,
  columnWidth = 368,
  em = 15.5,
  limit = 10,
  maxLines = 2
): RagLine[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  let words = clean ? clean.split(' ') : [''];
  const spaceW = 0.27 * em;

  const fullW =
    words.reduce((sum, wd) => sum + estimateSerifWordWidth(wd, em), 0) +
    Math.max(0, words.length - 1) * spaceW;

  if (fullW <= columnWidth) {
    return [{ text: clean, tracking: 0, space: 0, pct: Math.round((fullW / columnWidth) * 100) }];
  }

  const maxCapacity = columnWidth * maxLines * (1 + limit / 100);
  if (fullW > maxCapacity && words.length > 4) {
    const trimmed: string[] = [];
    let acc = 0;
    for (const wd of words) {
      const ww = estimateSerifWordWidth(wd, em) + (trimmed.length ? spaceW : 0);
      if (acc + ww > maxCapacity - em) break;
      trimmed.push(wd);
      acc += ww;
    }
    if (trimmed.length) {
      trimmed[trimmed.length - 1] = `${trimmed[trimmed.length - 1].replace(/[ .,;:]+$/, '')}…`;
      words = trimmed;
    }
  }

  const n = words.length;
  const w = words.map((wd) => estimateSerifWordWidth(wd, em));

  const bond = (idx: number): number => {
    if (idx + 1 >= n) return 0;
    const c = words[idx].toLowerCase().replace(/^\W+/, '');
    const next = words[idx + 1];
    if (/^[-–—]/.test(next) || NEVER_END.test(c) || /^[$\u00a3€]?\d[\d.,]*$/.test(c)) return 80;
    if (RARE_END.test(c)) return 28;
    if (AVOID_END.test(c)) return 18;
    return /^[A-Z]/.test(words[idx]) && /^[A-Z]/.test(next) && !/[.!?,;:]$/.test(words[idx]) ? 12 : 0;
  };

  const lineWidth = (a: number, b: number): number =>
    w.slice(a, b).reduce((x, y) => x + y, 0) + Math.max(0, b - a - 1) * spaceW;

  // Good Rag §12: for two-line entries, prefer lines of similar length or a slightly shorter last line
  if (maxLines === 2 && n >= 3) {
    let bestSplit: { score: number; k: number; u1: number; w1: number; w2: number } | null = null;
    for (let k = 1; k < n; k++) {
      const w1 = lineWidth(0, k);
      const w2 = lineWidth(k, n);
      const chars1 = words.slice(0, k).join(' ').length;
      const give1 = ((k - 1) * spaceW * limit) / 100 + (chars1 * em * limit) / 1000;
      const chars2 = words.slice(k).join(' ').length;
      const give2 = ((n - k - 1) * spaceW * limit) / 100 + (chars2 * em * limit) / 1000;
      if (w1 > columnWidth + give1 || w2 > columnWidth + give2) continue;

      const u1 = w1 <= columnWidth ? 0 : -(w1 - columnWidth) / Math.max(give1, 1e-6);
      const u2 = w2 <= columnWidth ? 0 : -(w2 - columnWidth) / Math.max(give2, 1e-6);
      const diffPct = ((w1 - w2) / columnWidth) * 100;
      const balanceCost = diffPct * diffPct * (w1 >= w2 ? 0.45 : 1.25);
      const stubCost = (n - k === 1 ? 9000 : 0) + (w2 < columnWidth * 0.3 ? 180 : 0);
      const spacingCost = 16 * (u1 * u1 + u2 * u2);
      const punctBonus = /[,:;—–]$/.test(words[k - 1]) ? -10 : 0;
      const score = balanceCost + stubCost + spacingCost + bond(k - 1) + punctBonus;
      if (!bestSplit || score < bestSplit.score) {
        bestSplit = { score, k, u1, w1, w2 };
      }
    }
    if (bestSplit) {
      return [
        {
          text: words.slice(0, bestSplit.k).join(' '),
          tracking: Math.round(bestSplit.u1 * limit),
          space: Math.round(bestSplit.u1 * limit),
          pct: Math.round((bestSplit.w1 / columnWidth) * 100),
        },
        {
          text: words.slice(bestSplit.k).join(' '),
          tracking: 0,
          space: 0,
          pct: Math.round((bestSplit.w2 / columnWidth) * 100),
        },
      ];
    }
  }

  interface Node {
    cost: number;
    u: number | null;
    prev: Node | null;
    a: number;
    b: number;
    len: number;
  }

  let best: Node | null = null;
  for (let e = 0; e <= 8; e++) {
    const edge = columnWidth * (1 - e / 100);
    const at: Node[][] = Array.from({ length: n + 1 }, () => []);
    at[0].push({ cost: e * e * 1.5, u: null, prev: null, a: 0, b: 0, len: 0 });
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b <= n && at[a].length; b++) {
        const isLast = b === n;
        const gaps = b - a - 1;
        const lw = lineWidth(a, b);
        const chars = words.slice(a, b).join(' ').length;
        const give = (gaps * spaceW * limit) / 100 + (chars * em * limit) / 1000;
        let u =
          give <= 0
            ? 0
            : lw > edge
              ? -(lw - edge) / give
              : isLast
                ? 0
                : Math.min(1, (edge - lw) / give);
        if (u < -1) {
          if (gaps) break;
          u = 0;
        }
        const short = isLast ? 0 : Math.max(0, ((edge - lw - u * give) / columnWidth) * 100);
        const dent = Math.max(0, short - 4);
        let cost = short * short + 8 * dent * dent + 16 * u * u + (isLast ? 0 : bond(b - 1));
        if (isLast && a > 0) {
          cost += (gaps ? 0 : 9000) + (lw < columnWidth * 0.25 ? 60 : 0);
        }
        let from: Node | null = null;
        for (const p of at[a]) {
          const jump = p.u === null || isLast ? 0 : 20 * (p.u - u) ** 2;
          const totalCost = p.cost + cost + jump;
          if (!from || totalCost < from.cost) {
            from = { cost: totalCost, u, prev: p, a, b, len: (lw + u * give) / columnWidth };
          }
        }
        if (from) at[b].push(from);
      }
    }
    for (const x of at[n]) {
      if (!best || x.cost < best.cost) best = x;
    }
  }

  const out: RagLine[] = [];
  for (let cur: Node | null = best; cur && cur.prev; cur = cur.prev) {
    const isFinal = out.length === 0;
    const uVal = cur.u ?? 0;
    out.unshift({
      text: words.slice(cur.a, cur.b).join(' '),
      tracking: isFinal ? 0 : Math.round(uVal * limit),
      space: isFinal ? 0 : Math.round(uVal * limit),
      pct: Math.round(cur.len * 100),
    });
  }
  return out;
}

function svgSpacingAttrs(line: RagLine): string {
  let attrs = '';
  if (line.tracking !== 0) {
    attrs += ` letter-spacing="${(line.tracking / 1000).toFixed(4)}em"`;
  }
  if (line.space !== 0) {
    attrs += ` word-spacing="${((line.space / 100) * 0.25).toFixed(4)}em"`;
  }
  return attrs;
}

function deskGlyphMarkup(state: DeskState, stroke: string, accent: string): string {
  if (state === 'morning') {
    return `<g fill="none" stroke="${stroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h10v4a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><path d="M12 9.5h1.5a2 2 0 0 1 0 4H12"/><path d="M5 4.8c0-1 .8-1.4.8-2.3M8.5 4.8c0-1 .8-1.4.8-2.3" stroke="${accent}"/></g>`;
  }
  if (state === 'afternoon') {
    return `<g fill="none" stroke="${stroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5h4.5a2 2 0 0 1 2 2V16a1.5 1.5 0 0 0-1.5-1.5H2z"/><path d="M15 4.5h-4.5a2 2 0 0 0-2 2V16a1.5 1.5 0 0 1 1.5-1.5H15z"/><path d="M4.2 8h2.5M4.2 10.5h2.5M10.4 8h2.5" stroke="${accent}"/></g>`;
  }
  return `<g fill="none" stroke="${stroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M12.8 11.4A5.6 5.6 0 0 1 5.6 4.2a5.8 5.8 0 1 0 7.2 7.2z"/><circle cx="12.5" cy="4.2" r="0.7" fill="${accent}" stroke="none"/></g>`;
}

export function buildNotebookSvg(params: {
  mode: 'light' | 'dark';
  deskState: DeskState;
  matchOutcome: MatchOutcome;
  repo: string;
  commitMessage: string;
  commitMeta: string;
  homelab: string;
  dateLabel?: string;
}): string {
  const {
    mode,
    deskState,
    matchOutcome,
    repo,
    commitMessage,
    commitMeta,
    homelab,
    dateLabel = '19 Dec 2026',
  } = params;

  const p =
    mode === 'dark'
      ? {
          bg: '#0F130E',
          border: '#2A3626',
          rule: '#232D20',
          ink: '#ECEBE4',
          accent: '#8FB87B',
          muted: '#8B9985',
          subtle: '#657360',
          ledgerTint: '#141A13',
          hole: '#0A0D09',
        }
      : {
          bg: '#F9FDF7',
          border: '#C5D4BF',
          rule: '#DCE6D7',
          ink: '#1B2418',
          accent: '#226E00',
          muted: '#4F6648',
          subtle: '#72876A',
          ledgerTint: '#F2F8EE',
          hole: '#E7EFE3',
        };

  const state = DESK_STATES[deskState];
  const match = MATCH_PRESETS[matchOutcome];
  const msgLines = ragLines(commitMessage, 368, 15.5, 10, 2);
  const line1Attrs = svgSpacingAttrs(msgLines[0]);
  const line2Svg = msgLines[1]
    ? `<text x="36" y="157" font-family="Georgia, 'Times New Roman', serif" font-size="15.5" fill="${p.ink}"${svgSpacingAttrs(msgLines[1])}>${escapeXml(msgLines[1].text)}</text>`
    : '';
  const metaY = msgLines[1] ? 183 : 163;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="278" viewBox="0 0 820 278" role="img" aria-label="Lab Notebook index card for Arabinda07">
  <title>Arabinda07 — Lab Notebook</title>
  <rect x="0.75" y="0.75" width="818.5" height="276.5" rx="4" fill="${p.bg}" stroke="${p.border}" stroke-width="1.2"/>
  <rect x="6" y="6" width="808" height="266" rx="2" fill="none" stroke="${p.rule}" stroke-width="0.9"/>

  <rect x="6.5" y="210" width="807" height="61.5" rx="1" fill="${p.ledgerTint}"/>
  <line x1="28" y1="54" x2="792" y2="54" stroke="${p.border}" stroke-width="1"/>
  <line x1="28" y1="210" x2="792" y2="210" stroke="${p.border}" stroke-width="1"/>
  <line x1="28" y1="92" x2="412" y2="92" stroke="${p.rule}" stroke-width="0.75" stroke-dasharray="2 3"/>
  <line x1="464" y1="92" x2="792" y2="92" stroke="${p.rule}" stroke-width="0.75" stroke-dasharray="2 3"/>
  <line x1="438" y1="70" x2="438" y2="196" stroke="${p.rule}" stroke-width="1"/>

  <text x="36" y="36" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" font-weight="600" letter-spacing="1.6" fill="${p.accent}">LAB NOTEBOOK · INDEX CARD</text>
  <text x="752" y="36" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="0.8" fill="${p.muted}">NO. 2026.353</text>
  <circle cx="776" cy="32" r="6" fill="${p.hole}" stroke="${p.border}" stroke-width="1"/>

  <text x="36" y="83" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="1.1" fill="${p.muted}">I. CURRENTLY BUILDING</text>
  <text x="36" y="113" font-family="Georgia, 'Times New Roman', serif" font-size="18.5" font-weight="700" fill="${p.accent}">${escapeXml(repo)}</text>
  <text x="36" y="137" font-family="Georgia, 'Times New Roman', serif" font-size="15.5" fill="${p.ink}"${line1Attrs}>${escapeXml(msgLines[0].text)}</text>
  ${line2Svg}
  <text x="36" y="${metaY}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" fill="${p.subtle}">${escapeXml(commitMeta)}</text>

  <text x="464" y="83" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="1.1" fill="${p.muted}">II. DESK &amp; HOMELAB</text>
  <g transform="translate(464, 98)">${deskGlyphMarkup(deskState, p.accent, p.muted)}</g>
  <text x="490" y="113" font-family="Georgia, 'Times New Roman', serif" font-size="16" font-weight="700" fill="${p.ink}">${escapeXml(state.label)}</text>
  <text x="464" y="139" font-family="Georgia, 'Times New Roman', serif" font-size="14.5" fill="${p.muted}">Homelab — <tspan fill="${p.ink}">${escapeXml(homelab)}</tspan></text>
  <text x="464" y="165" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" fill="${p.subtle}">${escapeXml(state.window)} · Synced ${escapeXml(state.sampleTime)}</text>
  <text x="464" y="185" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" fill="${p.subtle}">Updated quietly every 6 hours</text>

  <text x="36" y="236" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" letter-spacing="1.1" fill="${p.muted}">III. MATCHDAY MOOD</text>
  <text x="200" y="236" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" font-weight="600" fill="${p.accent}">${escapeXml(match.score)}</text>
  <text x="36" y="257" font-family="Georgia, 'Times New Roman', serif" font-size="14.5" font-style="italic" fill="${p.ink}">“${escapeXml(match.note)}”</text>
  <text x="784" y="256" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" fill="${p.subtle}">${escapeXml(dateLabel)}</text>
</svg>`;
}

export function buildHeroStateSvg(mode: 'light' | 'dark', deskState: DeskState): string {
  const p =
    mode === 'dark'
      ? {
          bg: '#0F130E',
          border: '#2A3626',
          ink: '#ECEBE4',
          accent: '#8FB87B',
          muted: '#8B9985',
        }
      : {
          bg: '#F9FDF7',
          border: '#C5D4BF',
          ink: '#1B2418',
          accent: '#226E00',
          muted: '#4F6648',
        };
  const state = DESK_STATES[deskState];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="820" height="44" viewBox="0 0 820 44" role="img" aria-label="Desk state caption">
  <rect x="0.5" y="0.5" width="819" height="43" rx="3" fill="${p.bg}" stroke="${p.border}" stroke-width="1"/>
  <g transform="translate(18, 13)">${deskGlyphMarkup(deskState, p.accent, p.muted)}</g>
  <text x="44" y="26" font-family="Georgia, 'Times New Roman', serif" font-size="13.5" font-style="italic" fill="${p.ink}">${escapeXml(state.folio)} — ${escapeXml(state.label)}</text>
  <text x="802" y="26" text-anchor="end" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5" fill="${p.muted}">19 Dec 2026 · ${escapeXml(state.sampleTime)}</text>
</svg>`;
}
