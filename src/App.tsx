import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  MessageSquareDashed,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import originalReadme from '../README.md?raw';
import { MarkdownPreview, extractHtmlComments } from './utils/markdown';

const STORAGE_KEY = 'arabinda07-readme-draft';
const THEME_KEY = 'arabinda07-readme-theme';

type ViewMode = 'preview' | 'edit' | 'raw';

export default function App() {
  const [markdown, setMarkdown] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved !== null ? saved : originalReadme;
    } catch {
      return originalReadme;
    }
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  const [viewMode, setViewMode] = useState<ViewMode>('preview');
  const [showComments, setShowComments] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const isModified = markdown !== originalReadme;
  const hiddenComments = useMemo(() => extractHtmlComments(markdown), [markdown]);
  const lineCount = useMemo(() => markdown.split('\n').length, [markdown]);
  const byteSize = useMemo(
    () => new TextEncoder().encode(markdown).length,
    [markdown]
  );

  useEffect(() => {
    try {
      if (markdown === originalReadme) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, markdown);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [markdown]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = markdown;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'README.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    setMarkdown(originalReadme);
  };

  const handleUncommentStarter = () => {
    const uncommented = markdown
      .replace(/<!--\s*/g, '')
      .replace(/\s*-->/g, '')
      .replace(/\n{3,}/g, '\n\n');
    setMarkdown(uncommented);
    setShowComments(false);
    setViewMode('edit');
  };

  const rawLines = markdown.split('\n');

  const surfaceBg = isDark ? 'bg-[#0d1117]' : 'bg-[#f6f8fa]';
  const headerBg = isDark
    ? 'bg-[#010409] border-[#30363d]'
    : 'bg-[#f6f8fa] border-[#d0d7de]';
  const cardBg = isDark
    ? 'bg-[#0d1117] border-[#30363d]'
    : 'bg-white border-[#d0d7de]';
  const cardHeaderBg = isDark
    ? 'bg-[#161b22] border-[#30363d]'
    : 'bg-[#f6f8fa] border-[#d0d7de]';
  const textPrimary = isDark ? 'text-[#e6edf3]' : 'text-[#1f2328]';
  const textMuted = isDark ? 'text-[#8d96a0]' : 'text-[#656d76]';
  const buttonSubtle = isDark
    ? 'border-[#30363d] bg-[#21262d] text-[#e6edf3] hover:bg-[#30363d]'
    : 'border-[#d0d7de] bg-[#f6f8fa] text-[#1f2328] hover:bg-[#eaeef2]';
  const tabActive = isDark
    ? 'bg-[#0d1117] text-[#e6edf3] border-[#30363d]'
    : 'bg-white text-[#1f2328] border-[#d0d7de]';
  const tabInactive = isDark
    ? 'text-[#8d96a0] hover:text-[#e6edf3] border-transparent'
    : 'text-[#656d76] hover:text-[#1f2328] border-transparent';

  return (
    <div className={`min-h-screen transition-colors ${surfaceBg} ${textPrimary}`}>
      {/* Top Repository Bar */}
      <header className={`border-b ${headerBg}`}>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <BookOpen className={`h-5 w-5 shrink-0 ${textMuted}`} />
            <div className="flex items-baseline gap-1.5 text-sm sm:text-base">
              <span className={isDark ? 'text-[#4493f8]' : 'text-[#0969da]'}>
                Arabinda07
              </span>
              <span className={textMuted}>/</span>
              <span className="font-semibold">Arabinda07</span>
            </div>
            <span
              className={`hidden rounded-full border px-2 py-0.5 text-xs font-medium sm:inline-block ${
                isDark
                  ? 'border-[#30363d] text-[#8d96a0]'
                  : 'border-[#d0d7de] text-[#656d76]'
              }`}
            >
              Profile README
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isModified && (
              <button
                type="button"
                onClick={handleReset}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${buttonSubtle}`}
                title="Reset to imported README.md"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${buttonSubtle}`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#3fb950]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${buttonSubtle}`}
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className={`inline-flex cursor-pointer items-center justify-center rounded-md border p-1.5 transition-colors ${buttonSubtle}`}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {isDark ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {/* README Card */}
        <section className={`overflow-hidden rounded-lg border ${cardBg}`}>
          {/* Card Header with Tabs */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 pt-2 ${cardHeaderBg}`}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-t-md border border-b-0 px-3 py-2 text-xs font-medium transition-colors ${
                  viewMode === 'preview' ? tabActive : tabInactive
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-t-md border border-b-0 px-3 py-2 text-xs font-medium transition-colors ${
                  viewMode === 'edit' ? tabActive : tabInactive
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setViewMode('raw')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-t-md border border-b-0 px-3 py-2 text-xs font-medium transition-colors ${
                  viewMode === 'raw' ? tabActive : tabInactive
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Raw
              </button>
            </div>

            <div className={`flex items-center gap-3 pb-2 text-xs ${textMuted}`}>
              <span className="font-mono">README.md</span>
              <span className="hidden sm:inline">
                {lineCount} {lineCount === 1 ? 'line' : 'lines'} · {byteSize} bytes
              </span>
            </div>
          </div>

          {/* Preview Mode */}
          {viewMode === 'preview' && (
            <div className="p-6 sm:p-8">
              <MarkdownPreview content={markdown} isDark={isDark} />
            </div>
          )}

          {/* Edit Mode (Split Pane) */}
          {viewMode === 'edit' && (
            <div className="grid grid-cols-1 lg:grid-cols-2">
              <div
                className={`flex flex-col border-b lg:border-r lg:border-b-0 ${
                  isDark ? 'border-[#30363d]' : 'border-[#d0d7de]'
                }`}
              >
                <div
                  className={`flex items-center justify-between border-b px-4 py-2 text-xs font-medium ${textMuted} ${
                    isDark ? 'border-[#21262d]' : 'border-[#eaeef2]'
                  }`}
                >
                  <span>Markdown Source</span>
                  {isModified && (
                    <span className="text-[#d29922]">Unsaved locally in repo</span>
                  )}
                </div>
                <textarea
                  value={markdown}
                  onChange={(e) => setMarkdown(e.target.value)}
                  spellCheck={false}
                  aria-label="README.md Markdown editor"
                  className={`min-h-[360px] w-full flex-1 resize-y p-4 text-[13px] leading-6 focus:outline-none ${
                    isDark
                      ? 'bg-[#0d1117] text-[#e6edf3]'
                      : 'bg-white text-[#1f2328]'
                  }`}
                />
              </div>

              <div className="flex flex-col">
                <div
                  className={`border-b px-4 py-2 text-xs font-medium ${textMuted} ${
                    isDark ? 'border-[#21262d]' : 'border-[#eaeef2]'
                  }`}
                >
                  Live Preview
                </div>
                <div className="min-h-[360px] flex-1 p-6">
                  <MarkdownPreview content={markdown} isDark={isDark} />
                </div>
              </div>
            </div>
          )}

          {/* Raw Mode */}
          {viewMode === 'raw' && (
            <div className="overflow-x-auto p-4">
              <table className="w-full border-collapse font-mono text-[13px] leading-6">
                <tbody>
                  {rawLines.map((line, index) => (
                    <tr key={index}>
                      <td
                        className={`w-10 pr-4 text-right align-top select-none ${textMuted}`}
                      >
                        {index + 1}
                      </td>
                      <td className="whitespace-pre-wrap break-words align-top">
                        {line || '\u00A0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Hidden HTML Comment Notice (sourced directly from README.md) */}
        {hiddenComments.length > 0 && (
          <section
            className={`mt-4 rounded-lg border px-4 py-3 ${
              isDark
                ? 'border-[#30363d] bg-[#161b22]'
                : 'border-[#d0d7de] bg-white'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <MessageSquareDashed className={`h-4 w-4 shrink-0 ${textMuted}`} />
                <span className={textMuted}>
                  This <code className="font-mono">README.md</code> contains{' '}
                  {hiddenComments.length} hidden HTML comment{' '}
                  {hiddenComments.length === 1 ? 'block' : 'blocks'} (not shown
                  on GitHub profiles).
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowComments((prev) => !prev)}
                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${buttonSubtle}`}
                >
                  {showComments ? 'Hide comment' : 'View comment'}
                </button>
                <button
                  type="button"
                  onClick={handleUncommentStarter}
                  className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    isDark
                      ? 'border-[#2ea043] bg-[#238636] text-white hover:bg-[#2ea043]'
                      : 'border-[#1f883d]/20 bg-[#1f883d] text-white hover:bg-[#1a7f37]'
                  }`}
                >
                  Uncomment in editor
                </button>
              </div>
            </div>

            {showComments && (
              <div className="mt-3 space-y-2">
                {hiddenComments.map((comment, idx) => (
                  <pre
                    key={idx}
                    className={`overflow-x-auto rounded-md border p-3 text-xs leading-relaxed ${
                      isDark
                        ? 'border-[#30363d] bg-[#0d1117] text-[#8d96a0]'
                        : 'border-[#d0d7de] bg-[#f6f8fa] text-[#656d76]'
                    }`}
                  >
                    {comment}
                  </pre>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Concise repository provenance footer */}
        <footer className={`mt-6 text-center text-xs ${textMuted}`}>
          Imported from <span className="font-mono">Arabinda07/Arabinda07</span> —{' '}
          edits are saved in your browser until you copy or download{' '}
          <span className="font-mono">README.md</span>.
        </footer>
      </main>
    </div>
  );
}
