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
      : '- *Its empty, leave a&nbsp;note or book/movie&nbsp;recommendation*';
  return baseReadme.replace(
    /(<!-- GUESTBOOK:START -->)[\s\S]*?(<!-- GUESTBOOK:END -->)/,
    `$1\n${blockBody}\n$2`
  );
}
