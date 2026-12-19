import React from 'react';

function sanitizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function stripHtmlComments(markdown: string): string {
  return markdown.replace(/<!--[\s\S]*?-->/g, '');
}

export function extractHtmlComments(markdown: string): string[] {
  const matches = markdown.match(/<!--[\s\S]*?-->/g);
  return matches ? matches.map((m) => m.replace(/^<!--\s?/, '').replace(/\s?-->$/, '').trim()) : [];
}

function renderInline(text: string, keyPrefix: string, isDark: boolean): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /(`[^`]+`|!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|_[^_]+_)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${tokenIdx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className={`rounded-md px-1.5 py-0.5 text-[85%] ${
            isDark
              ? 'bg-[#6e7681]/40 text-[#e6edf3]'
              : 'bg-[#afb8c1]/25 text-[#1f2328]'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('![')) {
      const m = token.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      const safeSrc = m ? sanitizeUrl(m[2]) : null;
      if (m && safeSrc) {
        nodes.push(
          <img
            key={key}
            src={safeSrc}
            alt={m[1]}
            className="inline-block max-w-full rounded-md align-middle"
          />
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('[')) {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const safeHref = m ? sanitizeUrl(m[2]) : null;
      if (m && safeHref) {
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target={safeHref.startsWith('#') ? undefined : '_blank'}
            rel={safeHref.startsWith('#') ? undefined : 'noopener noreferrer'}
            className={`hover:underline ${
              isDark ? 'text-[#4493f8]' : 'text-[#0969da]'
            }`}
          >
            {renderInline(m[1], `${key}-a`, isDark)}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {renderInline(token.slice(2, -2), `${key}-b`, isDark)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="line-through opacity-80">
          {renderInline(token.slice(2, -2), `${key}-d`, isDark)}
        </del>
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic">
          {renderInline(token.slice(1, -1), `${key}-i`, isDark)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

interface MarkdownPreviewProps {
  content: string;
  isDark: boolean;
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({
  content,
  isDark,
}) => {
  const cleaned = stripHtmlComments(content).replace(/\r\n/g, '\n');
  const lines = cleaned.split('\n');
  const elements: React.ReactNode[] = [];

  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (line.trim() === '') {
      i++;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      elements.push(
        <pre
          key={`code-${blockKey++}`}
          className={`mb-4 overflow-x-auto rounded-md p-4 text-[13px] leading-relaxed ${
            isDark
              ? 'bg-[#161b22] text-[#e6edf3]'
              : 'bg-[#f6f8fa] text-[#1f2328]'
          }`}
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\s*\1\s*\1(\s|\1)*$/.test(line)) {
      elements.push(
        <hr
          key={`hr-${blockKey++}`}
          className={`my-6 h-[0.25em] border-0 ${
            isDark ? 'bg-[#30363d]' : 'bg-[#d0d7de]'
          }`}
        />
      );
      i++;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      const key = `h-${blockKey++}`;
      const divider = isDark
        ? 'border-b border-[#21262d] pb-2'
        : 'border-b border-[#d0d7de] pb-2';

      if (level === 1) {
        elements.push(
          <h1 key={key} className={`mt-2 mb-4 text-[2em] leading-tight font-semibold ${divider}`}>
            {renderInline(text, key, isDark)}
          </h1>
        );
      } else if (level === 2) {
        elements.push(
          <h2 key={key} className={`mt-4 mb-4 text-[1.5em] leading-tight font-semibold ${divider}`}>
            {renderInline(text, key, isDark)}
          </h2>
        );
      } else if (level === 3) {
        elements.push(
          <h3 key={key} className="mt-5 mb-3 text-[1.25em] leading-tight font-semibold">
            {renderInline(text, key, isDark)}
          </h3>
        );
      } else if (level === 4) {
        elements.push(
          <h4 key={key} className="mt-4 mb-2 text-[1em] leading-tight font-semibold">
            {renderInline(text, key, isDark)}
          </h4>
        );
      } else {
        elements.push(
          <h5 key={key} className="mt-4 mb-2 text-[0.875em] leading-tight font-semibold">
            {renderInline(text, key, isDark)}
          </h5>
        );
      }
      i++;
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const key = `bq-${blockKey++}`;
      elements.push(
        <blockquote
          key={key}
          className={`mb-4 border-l-4 pl-4 ${
            isDark
              ? 'border-[#30363d] text-[#8d96a0]'
              : 'border-[#d0d7de] text-[#656d76]'
          }`}
        >
          {quoteLines.map((qLine, idx) => (
            <p key={`${key}-${idx}`} className="mb-1 last:mb-0">
              {renderInline(qLine, `${key}-${idx}`, isDark)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i++;
      }
      const key = `ul-${blockKey++}`;
      elements.push(
        <ul key={key} className="mb-4 list-disc space-y-1.5 pl-6">
          {items.map((item, idx) => (
            <li key={`${key}-${idx}`}>
              {renderInline(item, `${key}-${idx}`, isDark)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      const key = `ol-${blockKey++}`;
      elements.push(
        <ol key={key} className="mb-4 list-decimal space-y-1.5 pl-6">
          {items.map((item, idx) => (
            <li key={`${key}-${idx}`}>
              {renderInline(item, `${key}-${idx}`, isDark)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^\s*([-*_])\s*\1\s*\1(\s|\1)*$/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    const key = `p-${blockKey++}`;
    elements.push(
      <p key={key} className="mb-4 leading-relaxed last:mb-0">
        {paraLines.map((pLine, idx) => (
          <React.Fragment key={`${key}-${idx}`}>
            {renderInline(pLine, `${key}-${idx}`, isDark)}
            {idx < paraLines.length - 1 && <br />}
          </React.Fragment>
        ))}
      </p>
    );
  }

  if (elements.length === 0) {
    return (
      <p
        className={`text-sm italic ${
          isDark ? 'text-[#8d96a0]' : 'text-[#656d76]'
        }`}
      >
        Nothing to preview. Add Markdown outside HTML comments to see it
        rendered here.
      </p>
    );
  }

  return (
    <div
      className={`text-[15px] leading-relaxed ${
        isDark ? 'text-[#e6edf3]' : 'text-[#1f2328]'
      }`}
    >
      {elements}
    </div>
  );
};
