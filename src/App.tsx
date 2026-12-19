import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import readmeSource from '../README.md?raw';
import renderNotebookPy from '../scripts/render_notebook.py?raw';
import updateGuestbookPy from '../scripts/update_guestbook.py?raw';
import syncProfileYml from '../.github/workflows/sync-profile.yml?raw';
import guestbookYml from '../.github/workflows/guestbook.yml?raw';
import issueTemplateYml from '../.github/ISSUE_TEMPLATE/guestbook.yml?raw';
import {
  DESK_STATES,
  MATCH_PRESETS,
  applyGuestbookToReadme,
  buildHeroStateSvg,
  buildNotebookSvg,
  sanitizeGuestbookText,
  sanitizeGuestbookUrl,
  type DeskState,
  type GuestbookEntry,
  type MatchOutcome,
} from './lib/notebook';

const HERO_LIGHT =
  '/assets/aistudio/Generated_Image_December_18__2026_-_10_12AM_97779346.jpg';
const HERO_DARK =
  '/assets/aistudio/Generated_Image_December_18__2026_-_9_17AM_4ee05285.jpg';

const GUESTBOOK_STORAGE_KEY = 'arabinda07-guestbook-sandbox';
const THEME_STORAGE_KEY = 'arabinda07-field-theme';

const LIVE_LATEST_WORK = {
  repo: 'Arabinda07',
  commitMessage: 'feat: initialize GitHub profile README viewer and editor app',
  commitMeta: 'ec6c91f · 19 Dec',
  homelab: 'Quiet & humming',
};

type FileId =
  | 'readme'
  | 'render'
  | 'guestbook_py'
  | 'sync_yml'
  | 'guestbook_yml'
  | 'issue_tpl'
  | 'svg_light'
  | 'svg_dark';

interface RepoFileTab {
  id: FileId;
  label: string;
  filename: string;
  mime: string;
  content: string;
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return false;
    } catch {
      return false;
    }
  });

  const [deskState, setDeskState] = useState<DeskState>('afternoon');
  const [matchOutcome, setMatchOutcome] = useState<MatchOutcome>('win');
  const [activeFile, setActiveFile] = useState<FileId>('readme');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [guestEntries, setGuestEntries] = useState<GuestbookEntry[]>(() => {
    try {
      const raw = localStorage.getItem(GUESTBOOK_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
    } catch {
      return [];
    }
  });

  const [noteInput, setNoteInput] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [authorInput, setAuthorInput] = useState('');
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [heroLoaded, setHeroLoaded] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(GUESTBOOK_STORAGE_KEY, JSON.stringify(guestEntries));
    } catch {
      // ignore storage errors
    }
  }, [guestEntries]);

  const currentMode = isDark ? 'dark' : 'light';

  const notebookSvgLight = useMemo(
    () =>
      buildNotebookSvg({
        mode: 'light',
        deskState,
        matchOutcome,
        ...LIVE_LATEST_WORK,
      }),
    [deskState, matchOutcome]
  );

  const notebookSvgDark = useMemo(
    () =>
      buildNotebookSvg({
        mode: 'dark',
        deskState,
        matchOutcome,
        ...LIVE_LATEST_WORK,
      }),
    [deskState, matchOutcome]
  );

  const activeNotebookSvg = isDark ? notebookSvgDark : notebookSvgLight;
  const activeHeroStateSvg = useMemo(
    () => buildHeroStateSvg(currentMode, deskState),
    [currentMode, deskState]
  );

  const liveReadme = useMemo(
    () => applyGuestbookToReadme(readmeSource, guestEntries),
    [guestEntries]
  );

  const repoFiles: RepoFileTab[] = useMemo(
    () => [
      {
        id: 'readme',
        label: 'README.md',
        filename: 'README.md',
        mime: 'text/markdown',
        content: liveReadme,
      },
      {
        id: 'render',
        label: 'render_notebook.py',
        filename: 'render_notebook.py',
        mime: 'text/x-python',
        content: renderNotebookPy,
      },
      {
        id: 'guestbook_py',
        label: 'update_guestbook.py',
        filename: 'update_guestbook.py',
        mime: 'text/x-python',
        content: updateGuestbookPy,
      },
      {
        id: 'sync_yml',
        label: 'sync-profile.yml',
        filename: 'sync-profile.yml',
        mime: 'text/yaml',
        content: syncProfileYml,
      },
      {
        id: 'guestbook_yml',
        label: 'guestbook.yml',
        filename: 'guestbook.yml',
        mime: 'text/yaml',
        content: guestbookYml,
      },
      {
        id: 'issue_tpl',
        label: 'ISSUE_TEMPLATE',
        filename: 'guestbook.yml',
        mime: 'text/yaml',
        content: issueTemplateYml,
      },
      {
        id: 'svg_light',
        label: 'notebook-light.svg',
        filename: 'notebook-light.svg',
        mime: 'image/svg+xml',
        content: notebookSvgLight,
      },
      {
        id: 'svg_dark',
        label: 'notebook-dark.svg',
        filename: 'notebook-dark.svg',
        mime: 'image/svg+xml',
        content: notebookSvgDark,
      },
    ],
    [
      liveReadme,
      notebookSvgLight,
      notebookSvgDark,
    ]
  );

  const selectedFile =
    repoFiles.find((f) => f.id === activeFile) ?? repoFiles[0];

  const triggerCopy = async (id: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1800);
    }
  };

  const handleGuestbookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNote = sanitizeGuestbookText(noteInput, 120);
    if (!cleanNote) {
      setFormNotice('Please add a short note or book recommendation first.');
      return;
    }

    const rawLink = linkInput.trim();
    const validLink = sanitizeGuestbookUrl(rawLink);
    if (rawLink && !validLink) {
      setFormNotice('Links must start with https:// or http:// (dropped unsafe URL).');
    } else {
      setFormNotice('Added to the rotating 3-line margin and synced to README.md.');
    }

    const cleanAuthor = sanitizeGuestbookText(authorInput, 32) || 'reader';
    const nextEntry: GuestbookEntry = {
      note: cleanNote,
      author: cleanAuthor,
      date: 'Dec 2026',
      link: validLink,
    };

    setGuestEntries((prev) => [nextEntry, ...prev].slice(0, 3));
    setNoteInput('');
    setLinkInput('');
    setAuthorInput('');
  };

  const deskMeta = DESK_STATES[deskState];

  return (
    <div className="min-h-screen bg-[#F9FDF7] text-[#1B2418] transition-colors duration-200 dark:bg-[#0F130E] dark:text-[#ECEBE4]">
      {/* Top Bar — 3 zones: Wordmark | Nav Links | Theme Switch */}
      <header className="sticky top-0 z-20 border-b border-[#DCE6D7] bg-[#F9FDF7]/95 backdrop-blur-sm transition-colors duration-200 dark:border-[#222B1F] dark:bg-[#0F130E]/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
          <a
            href="#profile"
            className="font-display shrink-0 whitespace-nowrap text-lg font-semibold tracking-tight text-[#226E00] dark:text-[#8FB87B]"
          >
            Arabinda07
          </a>

          <nav
            aria-label="Profile sections"
            className="hidden items-center gap-7 text-sm text-[#4F6648] md:flex dark:text-[#8B9985]"
          >
            <a
              href="#profile"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#1B2418] hover:underline hover:underline-offset-4 dark:hover:text-[#ECEBE4]"
            >
              Profile
            </a>
            <a
              href="#notebook"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#1B2418] hover:underline hover:underline-offset-4 dark:hover:text-[#ECEBE4]"
            >
              Lab Card
            </a>
            <a
              href="#guestbook"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#1B2418] hover:underline hover:underline-offset-4 dark:hover:text-[#ECEBE4]"
            >
              Guestbook
            </a>
            <a
              href="#files"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#1B2418] hover:underline hover:underline-offset-4 dark:hover:text-[#ECEBE4]"
            >
              Files
            </a>
          </nav>

          <button
            type="button"
            onClick={() => setIsDark((prev) => !prev)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md border border-[#C5D4BF] bg-[#F2F8EE] px-3.5 py-2 text-xs font-medium text-[#1B2418] transition-colors hover:bg-[#E7F0E1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#226E00] dark:border-[#2A3626] dark:bg-[#161D14] dark:text-[#ECEBE4] dark:hover:bg-[#1F291C] dark:focus-visible:outline-[#8FB87B]"
            aria-label={isDark ? 'Switch to light paper theme' : 'Switch to dark charcoal-moss theme'}
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[#8FB87B]" />
                <span>Paper Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-[#226E00]" />
                <span>Moss Dark</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12">
        {/* Dual-Theme Editorial Hero */}
        <section id="profile" className="scroll-mt-24">
          <div className="relative overflow-hidden rounded-md border border-[#C5D4BF] bg-[#EFECE2] dark:border-[#2A3626] dark:bg-[#141A13]">
            <div className="relative aspect-[16/9] w-full">
              {heroLoaded ? (
                <img
                  src={isDark ? HERO_DARK : HERO_LIGHT}
                  alt="Tuxedo cat mascot journaling at a desk beside bookshelves and ivy"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroLoaded(false)}
                  className="h-full w-full object-cover object-center transition-opacity duration-300"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#EFF6EB] text-sm text-[#4F6648] dark:bg-[#141A13] dark:text-[#8B9985]">
                  Hero artwork unavailable
                </div>
              )}

              {/* Subtle scrim strictly over the left negative-space wooden wall */}
              <div
                className="pointer-events-none absolute inset-y-0 left-0 hidden w-[44%] bg-gradient-to-r from-[#F5F2E6]/75 via-[#F5F2E6]/35 to-transparent sm:block dark:from-[#182419]/80 dark:via-[#182419]/35 dark:to-transparent"
                aria-hidden="true"
              />

              {/* Editorial Masthead typeset in the framed left negative space */}
              <div className="absolute inset-y-0 left-0 hidden w-[43%] flex-col justify-center px-6 lg:px-11 sm:flex">
                <p className="font-mono text-[10px] tracking-[0.12em] text-[#3B592D] lg:text-[11px] lg:tracking-[0.14em] dark:text-[#B6CFA9]">
                  Field Notebook · GitHub Profile
                </p>
                <h1 className="font-display mt-2.5 text-[clamp(1.75rem,3.6vw,3.1rem)] leading-[1.06] font-semibold tracking-tight text-[#162013] dark:text-[#F4F2E8]">
                  Arabinda07
                </h1>
                <div className="my-3.5 h-px w-16 bg-[#226E00]/50 lg:my-4 dark:bg-[#8FB87B]/60" />
                <p className="font-serif max-w-[26ch] text-balance text-[13.5px] leading-relaxed text-[#22301D] lg:text-[15.5px] dark:text-[#E5E3D6]">
                  Notes, small tools, and quiet experiments kept in the{'\u00A0'}open{'\u00A0'}— built slowly around{' '}
                  <em className="italic">Reflections</em>.
                </p>
                <p className="font-mono mt-3.5 text-[10px] whitespace-nowrap text-[#3B592D] tabular-nums lg:mt-4 lg:text-[11px] dark:text-[#A9C29C]">
                  {deskMeta.folio} · {deskMeta.sampleTime}
                </p>
              </div>
            </div>

            {/* Mobile-only clean editorial masthead below artwork */}
            <div className="border-t border-[#C5D4BF] bg-[#F9FDF7] px-5 py-5 sm:hidden dark:border-[#2A3626] dark:bg-[#0F130E]">
              <p className="font-mono text-[11px] tracking-[0.12em] text-[#4F6648] dark:text-[#8B9985]">
                Field Notebook · GitHub Profile
              </p>
              <h1 className="font-display mt-1 text-3xl font-semibold text-[#1B2418] dark:text-[#ECEBE4]">
                Arabinda07
              </h1>
              <p className="mt-2 text-balance text-sm leading-relaxed text-[#4F6648] dark:text-[#8B9985]">
                Notes, small tools, and quiet experiments kept in the{'\u00A0'}open{'\u00A0'}— built slowly around{' '}
                <em className="italic">Reflections</em>.
              </p>
            </div>
          </div>

          {/* Living Desk-State SVG Bar (mirrors assets/hero-state-*.svg) */}
          <div className="mt-3">
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(activeHeroStateSvg)}`}
              alt={`${deskMeta.folio} — ${deskMeta.label}`}
              className="block h-auto w-full rounded-sm"
            />
          </div>

          <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4F6648] dark:text-[#8B9985]">
            <span className="italic">
              Plate{'\u00A0'}1{'\u00A0'}— Dual-theme hero served via{' '}
              <code className="font-mono not-italic text-[11px]">&lt;picture&gt;</code> media queries
              (cold-press paper daylight / charcoal-moss lamp{'\u00A0'}light).
            </span>
            <span className="font-mono tabular-nums text-[11px]">
              IST auto-swap every 6h
            </span>
          </figcaption>
        </section>

        {/* Hairline Section Divider */}
        <div className="my-12 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Section 01: Lab Notebook Index Card */}
        <section id="notebook" className="scroll-mt-24">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-[#4F6648] dark:text-[#8B9985]">
                01. Typographic Index Card
              </p>
              <h2 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#1B2418] sm:text-3xl dark:text-[#ECEBE4]">
                Lab Notebook SVG
              </h2>
            </div>
            <p className="max-w-md text-balance text-sm leading-relaxed text-[#4F6648] dark:text-[#8B9985]">
              Replaces generic stat cards with a{'\u00A0'}printed library card generated every six{'\u00A0'}hours by{' '}
              <code className="font-mono text-[12px] text-[#226E00] dark:text-[#8FB87B]">
                scripts/render_notebook.py
              </code>
              .
            </p>
          </div>

          {/* Live SVG Card Preview */}
          <div className="mt-6">
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(activeNotebookSvg)}`}
              alt="Generated Lab Notebook SVG index card"
              className="block h-auto w-full rounded-sm"
            />
          </div>

          {/* Clean Single-Row Interactive Preview Controls */}
          <div className="mt-5 flex flex-col gap-4 border-t border-b border-[#DCE6D7] py-4 lg:flex-row lg:items-center lg:justify-between dark:border-[#222B1F]">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {/* IST Desk State Switcher */}
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#4F6648] dark:text-[#8B9985]">
                  IST Time:
                </span>
                <div className="inline-flex rounded-md border border-[#C5D4BF] bg-[#F2F8EE] p-0.5 dark:border-[#2A3626] dark:bg-[#141A13]">
                  {(['morning', 'afternoon', 'night'] as DeskState[]).map((state) => (
                    <button
                      key={state}
                      type="button"
                      onClick={() => setDeskState(state)}
                      className={`cursor-pointer whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                        deskState === state
                          ? 'bg-[#226E00] text-[#F9FDF7] dark:bg-[#8FB87B] dark:text-[#0F130E]'
                          : 'text-[#4F6648] hover:text-[#1B2418] dark:text-[#8B9985] dark:hover:text-[#ECEBE4]'
                      }`}
                    >
                      {state}
                    </button>
                  ))}
                </div>
              </div>

              {/* Arsenal Matchday Mood Switcher */}
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#4F6648] dark:text-[#8B9985]">
                  Arsenal:
                </span>
                <div className="inline-flex rounded-md border border-[#C5D4BF] bg-[#F2F8EE] p-0.5 dark:border-[#2A3626] dark:bg-[#141A13]">
                  {(['win', 'draw', 'loss'] as MatchOutcome[]).map((outcome) => (
                    <button
                      key={outcome}
                      type="button"
                      onClick={() => setMatchOutcome(outcome)}
                      className={`cursor-pointer whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        matchOutcome === outcome
                          ? 'bg-[#226E00] text-[#F9FDF7] dark:bg-[#8FB87B] dark:text-[#0F130E]'
                          : 'text-[#4F6648] hover:text-[#1B2418] dark:text-[#8B9985] dark:hover:text-[#ECEBE4]'
                      }`}
                    >
                      {MATCH_PRESETS[outcome].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => triggerCopy('svg', activeNotebookSvg)}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-[#C5D4BF] bg-transparent px-3 py-1.5 text-xs font-medium text-[#1B2418] transition-colors hover:bg-[#F2F8EE] dark:border-[#2A3626] dark:text-[#ECEBE4] dark:hover:bg-[#161D14]"
              >
                {copiedId === 'svg' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#226E00] dark:text-[#8FB87B]" />
                    <span>Copied SVG</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy SVG</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `notebook-${currentMode}.svg`,
                    activeNotebookSvg,
                    'image/svg+xml'
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md bg-[#226E00] px-3 py-1.5 text-xs font-medium text-[#F9FDF7] transition-opacity hover:opacity-90 dark:bg-[#8FB87B] dark:text-[#0F130E]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download SVG</span>
              </button>
            </div>
          </div>

          <p className="mt-3 text-xs text-[#4F6648] dark:text-[#8B9985]">
            Live snapshot initialized from <span className="font-mono">Arabinda07</span> commit{' '}
            <span className="font-mono tabular-nums">ec6c91f</span> (19{'\u00A0'}Dec{'\u00A0'}2026) and ESPN&apos;s
            free no-key Premier{'\u00A0'}League endpoint (<span className="font-mono">Arsenal{'\u00A0'}3–0{'\u00A0'}Coventry</span>).
          </p>
        </section>

        {/* Hairline Section Divider */}
        <div className="my-12 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Section 02: Zero-Server Guestbook */}
        <section id="guestbook" className="scroll-mt-24">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            {/* Left: Rotating 3-Line Recent Notes Margin */}
            <div className="lg:col-span-6">
              <p className="font-mono text-xs text-[#4F6648] dark:text-[#8B9985]">
                02. Zero-Server Backend
              </p>
              <h2 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#1B2418] sm:text-3xl dark:text-[#ECEBE4]">
                Margin Guestbook
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#4F6648] dark:text-[#8B9985]">
                Visitors open a{'\u00A0'}pre-filled GitHub{'\u00A0'}Issue. The{'\u00A0'}workflow parses and sanitizes their
                note, keeps the{'\u00A0'}newest three lines between HTML comment markers, replies with a{'\u00A0'}thank-you,
                and closes the{'\u00A0'}issue.
              </p>

              <div className="mt-6 border-t border-b border-[#C5D4BF] py-5 dark:border-[#2A3626]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] tracking-[0.08em] text-[#4F6648] dark:text-[#8B9985]">
                    Recent Notes ({guestEntries.length}/3)
                  </span>
                  {guestEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setGuestEntries([]);
                        setFormNotice(null);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#4F6648] hover:text-[#1B2418] dark:text-[#8B9985] dark:hover:text-[#ECEBE4]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Clear preview</span>
                    </button>
                  )}
                </div>

                {guestEntries.length === 0 ? (
                  <p className="mt-3 text-sm italic text-[#4F6648] dark:text-[#8B9985]">
                    The{'\u00A0'}margin is open{'\u00A0'}— try adding a{'\u00A0'}note on the{'\u00A0'}right to see the{'\u00A0'}sanitizer and
                    three-line rotation update <span className="font-mono not-italic">README.md</span>.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {guestEntries.map((entry, idx) => (
                      <li
                        key={`${entry.author}-${idx}-${entry.note.slice(0, 8)}`}
                        className="text-[15px] leading-relaxed text-[#1B2418] dark:text-[#ECEBE4]"
                      >
                        “{entry.note}”
                        {entry.link && (
                          <>
                            {' '}
                            <a
                              href={entry.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm text-[#226E00] underline underline-offset-4 dark:text-[#8FB87B]"
                            >
                              (link)
                            </a>
                          </>
                        )}
                        <span className="text-sm text-[#4F6648] dark:text-[#8B9985]">
                          {'\u00A0'}— <em className="italic">{entry.author}</em>, {entry.date}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <a
                href="https://github.com/Arabinda07/Arabinda07/issues/new?template=guestbook.yml&labels=guestbook"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#226E00] underline-offset-4 hover:underline dark:text-[#8FB87B]"
              >
                <span>Open real GitHub Issue template</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            {/* Right: Interactive Guestbook Form Simulator */}
            <div className="lg:col-span-6">
              <form
                onSubmit={handleGuestbookSubmit}
                className="rounded-md border border-[#C5D4BF] bg-[#F4F9F0] p-6 dark:border-[#2A3626] dark:bg-[#141A13]"
              >
                <h3 className="font-display text-lg font-semibold text-[#1B2418] dark:text-[#ECEBE4]">
                  Test the Issue parser
                </h3>
                <p className="mt-1 text-xs text-[#4F6648] dark:text-[#8B9985]">
                  Runs the{'\u00A0'}same HTML, Markdown, and URL sanitization rules as{' '}
                  <code className="font-mono">scripts/update_guestbook.py</code>.
                </p>

                <div className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="guest-note"
                      className="block text-xs font-medium text-[#1B2418] dark:text-[#ECEBE4]"
                    >
                      Note or book recommendation
                    </label>
                    <textarea
                      id="guest-note"
                      rows={3}
                      maxLength={180}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Reading 'The Elements of Typographic Style' — worth every margin note."
                      className="mt-1.5 w-full resize-none rounded-md border border-[#C5D4BF] bg-[#F9FDF7] px-3 py-2 text-sm text-[#1B2418] placeholder:text-[#72876A] focus:border-[#226E00] focus:outline-none dark:border-[#2A3626] dark:bg-[#0F130E] dark:text-[#ECEBE4] dark:placeholder:text-[#657360] dark:focus:border-[#8FB87B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="guest-link"
                        className="block text-xs font-medium text-[#1B2418] dark:text-[#ECEBE4]"
                      >
                        Link (optional)
                      </label>
                      <input
                        id="guest-link"
                        type="text"
                        value={linkInput}
                        onChange={(e) => setLinkInput(e.target.value)}
                        placeholder="https://..."
                        className="mt-1.5 w-full rounded-md border border-[#C5D4BF] bg-[#F9FDF7] px-3 py-2 font-mono text-xs text-[#1B2418] placeholder:text-[#72876A] focus:border-[#226E00] focus:outline-none dark:border-[#2A3626] dark:bg-[#0F130E] dark:text-[#ECEBE4] dark:placeholder:text-[#657360] dark:focus:border-[#8FB87B]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="guest-author"
                        className="block text-xs font-medium text-[#1B2418] dark:text-[#ECEBE4]"
                      >
                        Display name (optional)
                      </label>
                      <input
                        id="guest-author"
                        type="text"
                        maxLength={40}
                        value={authorInput}
                        onChange={(e) => setAuthorInput(e.target.value)}
                        placeholder="e.g., Ada"
                        className="mt-1.5 w-full rounded-md border border-[#C5D4BF] bg-[#F9FDF7] px-3 py-2 text-sm text-[#1B2418] placeholder:text-[#72876A] focus:border-[#226E00] focus:outline-none dark:border-[#2A3626] dark:bg-[#0F130E] dark:text-[#ECEBE4] dark:placeholder:text-[#657360] dark:focus:border-[#8FB87B]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="submit"
                      className="cursor-pointer whitespace-nowrap rounded-md bg-[#226E00] px-4 py-2 text-xs font-medium text-[#F9FDF7] transition-opacity hover:opacity-90 dark:bg-[#8FB87B] dark:text-[#0F130E]"
                    >
                      Add note to preview
                    </button>
                    {formNotice && (
                      <span className="text-xs text-[#4F6648] dark:text-[#8B9985]">
                        {formNotice}
                      </span>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>
        </section>

        {/* Hairline Section Divider */}
        <div className="my-12 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Section 03: Repository Source & Workflows */}
        <section id="files" className="scroll-mt-24">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs text-[#4F6648] dark:text-[#8B9985]">
                03. Repository Contents
              </p>
              <h2 className="font-display mt-1 text-2xl font-semibold tracking-tight text-[#1B2418] sm:text-3xl dark:text-[#ECEBE4]">
                Files &amp; GitHub Actions
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => triggerCopy(selectedFile.id, selectedFile.content)}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-[#C5D4BF] bg-transparent px-3 py-1.5 text-xs font-medium text-[#1B2418] transition-colors hover:bg-[#F2F8EE] dark:border-[#2A3626] dark:text-[#ECEBE4] dark:hover:bg-[#161D14]"
              >
                {copiedId === selectedFile.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#226E00] dark:text-[#8FB87B]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy file</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    selectedFile.filename,
                    selectedFile.content,
                    selectedFile.mime
                  )
                }
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-[#C5D4BF] bg-[#F2F8EE] px-3 py-1.5 text-xs font-medium text-[#1B2418] transition-colors hover:bg-[#E7F0E1] dark:border-[#2A3626] dark:bg-[#141A13] dark:text-[#ECEBE4] dark:hover:bg-[#1F291C]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <div className="mt-6 overflow-hidden rounded-md border border-[#C5D4BF] dark:border-[#2A3626]">
            {/* File Tabs */}
            <div className="flex overflow-x-auto border-b border-[#C5D4BF] bg-[#F2F8EE] px-2 pt-2 dark:border-[#2A3626] dark:bg-[#141A13]">
              {repoFiles.map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => setActiveFile(file.id)}
                  className={`cursor-pointer whitespace-nowrap rounded-t border border-b-0 px-3 py-2 font-mono text-[11.5px] transition-colors ${
                    activeFile === file.id
                      ? 'border-[#C5D4BF] bg-[#F9FDF7] font-medium text-[#226E00] dark:border-[#2A3626] dark:bg-[#0F130E] dark:text-[#8FB87B]'
                      : 'border-transparent text-[#4F6648] hover:text-[#1B2418] dark:text-[#8B9985] dark:hover:text-[#ECEBE4]'
                  }`}
                >
                  {file.label}
                </button>
              ))}
            </div>

            {/* Code Output */}
            <pre className="max-h-[460px] overflow-auto bg-[#F9FDF7] p-5 font-mono text-[12.5px] leading-relaxed text-[#1B2418] dark:bg-[#0F130E] dark:text-[#ECEBE4]">
              <code>{selectedFile.content}</code>
            </pre>
          </div>
        </section>

        {/* Print Colophon Footer */}
        <footer className="mt-16 border-t border-[#C5D4BF] pt-8 pb-4 text-center dark:border-[#2A3626]">
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-[#1B2418] dark:text-[#ECEBE4]">
            <a
              href="https://x.com/Arabinda07"
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-4 hover:text-[#226E00] hover:underline dark:hover:text-[#8FB87B]"
            >
              X / Twitter
            </a>
            <span aria-hidden="true" className="text-[#72876A] dark:text-[#657360]">
              ·
            </span>
            <a
              href="https://play.google.com/store"
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-4 hover:text-[#226E00] hover:underline dark:hover:text-[#8FB87B]"
            >
              Play Store
            </a>
            <span aria-hidden="true" className="text-[#72876A] dark:text-[#657360]">
              ·
            </span>
            <a
              href="mailto:hello@example.com"
              className="underline-offset-4 hover:text-[#226E00] hover:underline dark:hover:text-[#8FB87B]"
            >
              Email
            </a>
          </div>
          <p className="font-mono mt-3 text-[11.5px] tabular-nums text-[#4F6648] dark:text-[#8B9985]">
            Typeset via GitHub Actions • Last synced 19 Dec 2026, 15:53 IST.
          </p>
        </footer>
      </main>
    </div>
  );
}
