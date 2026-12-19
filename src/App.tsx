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
import stackLightSvg from '../assets/stack-light.svg?raw';
import stackDarkSvg from '../assets/stack-dark.svg?raw';
import botanicalLightSvg from '../assets/botanical-light.svg?raw';
import botanicalDarkSvg from '../assets/botanical-dark.svg?raw';
import {
  applyGuestbookToReadme,
  sanitizeGuestbookText,
  sanitizeGuestbookUrl,
  type GuestbookEntry,
} from './lib/notebook';

const GUESTBOOK_STORAGE_KEY = 'arabinda07-guestbook-sandbox';
const THEME_STORAGE_KEY = 'arabinda07-field-theme';

type FileId =
  | 'readme'
  | 'render'
  | 'guestbook_py'
  | 'sync_yml'
  | 'guestbook_yml'
  | 'issue_tpl'
  | 'stack_light'
  | 'stack_dark'
  | 'botanical_light'
  | 'botanical_dark';

interface SelectedWorkItem {
  slug: string;
  alt: string;
  href: string;
}

const SELECTED_WORK_ITEMS: SelectedWorkItem[] = [
  {
    slug: 'cricket-rivalries',
    alt: 'cricket-rivalries',
    href: 'https://github.com/Arabinda07/cricket-rivalries',
  },
  {
    slug: 'fantasy-premier-league',
    alt: 'Fantasy-Premier-League',
    href: 'https://github.com/Arabinda07/Fantasy-Premier-League',
  },
  {
    slug: 'client-project',
    alt: 'client_project',
    href: 'https://github.com/Arabinda07/client_project',
  },
  {
    slug: 'share-n-grow',
    alt: 'Share-N-Grow',
    href: 'https://github.com/Arabinda07/Share-N-Grow',
  },
];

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
  const [hasManualTheme, setHasManualTheme] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'dark' || saved === 'light';
    } catch {
      return false;
    }
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore storage errors
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  });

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

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  useEffect(() => {
    if (hasManualTheme) return;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setIsDark(media.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setIsDark(event.matches);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [hasManualTheme]);

  const handleToggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      setHasManualTheme(true);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    try {
      localStorage.setItem(GUESTBOOK_STORAGE_KEY, JSON.stringify(guestEntries));
    } catch {
      // ignore storage errors
    }
  }, [guestEntries]);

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
        id: 'stack_light',
        label: 'stack-light.svg',
        filename: 'stack-light.svg',
        mime: 'image/svg+xml',
        content: stackLightSvg,
      },
      {
        id: 'stack_dark',
        label: 'stack-dark.svg',
        filename: 'stack-dark.svg',
        mime: 'image/svg+xml',
        content: stackDarkSvg,
      },
      {
        id: 'botanical_light',
        label: 'botanical-light.svg',
        filename: 'botanical-light.svg',
        mime: 'image/svg+xml',
        content: botanicalLightSvg,
      },
      {
        id: 'botanical_dark',
        label: 'botanical-dark.svg',
        filename: 'botanical-dark.svg',
        mime: 'image/svg+xml',
        content: botanicalDarkSvg,
      },
    ],
    [liveReadme]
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
      setFormNotice('Please add a short note or recommendation first.');
      return;
    }

    const rawLink = linkInput.trim();
    const validLink = sanitizeGuestbookUrl(rawLink);
    if (rawLink && !validLink) {
      setFormNotice('Links must start with https:// or http:// (dropped unsafe URL).');
    } else {
      setFormNotice('Added to the rotating 3-line list and synced to README.md.');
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

  return (
    <div className="min-h-screen bg-[#F9FDF7] text-[#1B2418] transition-colors duration-200 dark:bg-[#0F130E] dark:text-[#ECEBE4]">
      {/* Top Bar — 3 zones: Wordmark | Nav Links | Theme Switch */}
      <header className="sticky top-0 z-20 border-b border-[#DCE6D7] bg-[#F9FDF7]/95 backdrop-blur-sm transition-colors duration-200 dark:border-[#222B1F] dark:bg-[#0F130E]/95">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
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
              href="#work"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#1B2418] hover:underline hover:underline-offset-4 dark:hover:text-[#ECEBE4]"
            >
              Work
            </a>
            <a
              href="#stack"
              className="shrink-0 whitespace-nowrap transition-colors hover:text-[#1B2418] hover:underline hover:underline-offset-4 dark:hover:text-[#ECEBE4]"
            >
              Stack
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
            onClick={handleToggleTheme}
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

      <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-10">
        {/* Exact Rendered GitHub Profile Preview */}
        <section id="profile" className="scroll-mt-24">
          <div className="overflow-hidden rounded-md border border-[#C5D4BF] dark:border-[#2A3626]">
            <img
              src={isDark ? '/assets/hero-dark.jpg' : '/assets/hero-light.jpg'}
              alt="Hi, I'm Arabinda, welcome to my github profile!"
              referrerPolicy="no-referrer"
              className="block h-auto w-full"
            />
          </div>
        </section>

        <div className="my-10 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Selected Work Showcase */}
        <section id="work" className="scroll-mt-24">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1B2418] dark:text-[#ECEBE4]">
            Selected Work
          </h2>
          <div className="mt-4 space-y-3.5">
            <a
              href="https://play.google.com/store/apps/details?id=com.arabinda.reflections"
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-md transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#226E00] dark:focus-visible:outline-[#8FB87B]"
            >
              <img
                src={
                  isDark
                    ? '/assets/work-reflections-dark.svg'
                    : '/assets/work-reflections-light.svg'
                }
                alt="Reflections on Google Play"
                className="block h-auto w-full"
              />
            </a>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {SELECTED_WORK_ITEMS.map((item) => (
                <a
                  key={item.slug}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-md transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#226E00] dark:focus-visible:outline-[#8FB87B]"
                >
                  <img
                    src={`/assets/work-${item.slug}-${isDark ? 'dark' : 'light'}.svg`}
                    alt={item.alt}
                    className="block h-auto w-full"
                  />
                </a>
              ))}
            </div>
          </div>
        </section>

        <div className="my-10 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Auto-Detected Stack Section with Simple Icons */}
        <section id="stack" className="scroll-mt-24">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1B2418] dark:text-[#ECEBE4]">
            Stack
          </h2>
          <div className="mt-4">
            <img
              src={isDark ? '/assets/stack-dark.svg' : '/assets/stack-light.svg'}
              alt="Tech stack detected from public GitHub repositories"
              className="block h-auto w-full rounded-md"
            />
          </div>
        </section>

        <div className="my-10 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Botanical Commit-Growth Ivy Vine */}
        <section id="growth" aria-label="GitHub contribution vine" className="scroll-mt-24">
          <img
            src={
              isDark
                ? '/assets/botanical-dark.svg'
                : '/assets/botanical-light.svg'
            }
            alt="Botanical ivy vine grown from GitHub contributions"
            className="block h-auto w-full rounded-md"
          />
        </section>

        <div className="my-10 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Streamlined Guestbook */}
        <section id="guestbook" className="scroll-mt-24">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1B2418] dark:text-[#ECEBE4]">
                Guestbook
              </h2>
              <p className="mt-3 text-[15px] leading-relaxed text-[#4F6648] dark:text-[#8B9985]">
                If you are passing by, leave a{'\u00A0'}short note or recommend a{'\u00A0'}book or paper.
              </p>

              <a
                href="https://github.com/Arabinda07/Arabinda07/issues/new?template=guestbook.yml&labels=guestbook"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[#226E00] underline-offset-4 hover:underline dark:text-[#8FB87B]"
              >
                <span>Sign the guestbook →</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <div className="mt-6 border-t border-b border-[#C5D4BF] py-4 dark:border-[#2A3626]">
                {guestEntries.length > 0 && (
                  <div className="mb-2 flex justify-end">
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
                  </div>
                )}

                {guestEntries.length === 0 ? (
                  <ul className="list-disc pl-5 text-[15px] italic text-[#4F6648] dark:text-[#8B9985]">
                    <li>
                      Its empty, leave a{'\u00A0'}note or book/movie{'\u00A0'}recommendation
                    </li>
                  </ul>
                ) : (
                  <ul className="list-disc space-y-2.5 pl-5">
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
            </div>

            {/* Interactive Guestbook Issue Parser Sandbox */}
            <div className="lg:col-span-6">
              <form
                onSubmit={handleGuestbookSubmit}
                className="rounded-md border border-[#C5D4BF] bg-[#F4F9F0] p-5 dark:border-[#2A3626] dark:bg-[#141A13]"
              >
                <h3 className="font-display text-base font-semibold text-[#1B2418] dark:text-[#ECEBE4]">
                  Test the Issue parser
                </h3>
                <div className="mt-4 space-y-3.5">
                  <div>
                    <label
                      htmlFor="guest-note"
                      className="block text-xs font-medium text-[#1B2418] dark:text-[#ECEBE4]"
                    >
                      Note or recommendation
                    </label>
                    <textarea
                      id="guest-note"
                      rows={2}
                      maxLength={180}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Reading 'The Elements of Typographic Style' — worth every margin note."
                      className="mt-1.5 w-full resize-none rounded-md border border-[#C5D4BF] bg-[#F9FDF7] px-3 py-2 text-sm text-[#1B2418] placeholder:text-[#72876A] focus:border-[#226E00] focus:outline-none dark:border-[#2A3626] dark:bg-[#0F130E] dark:text-[#ECEBE4] dark:placeholder:text-[#657360] dark:focus:border-[#8FB87B]"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                        Name (optional)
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

        <div className="my-10 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Official Icon Footer (exact match to README.md) */}
        <footer className="flex items-center justify-center gap-8 py-2">
          <a
            href="https://x.com/AuroSaha1"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="X"
            title="X (@AuroSaha1)"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#226E00] dark:focus-visible:outline-[#8FB87B]"
          >
            <img
              src={isDark ? '/assets/icon-x-dark.svg' : '/assets/icon-x-light.svg'}
              alt="X"
              width={22}
              height={22}
            />
          </a>
          <a
            href="https://play.google.com/store/apps/details?id=com.arabinda.reflections"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Google Play Store"
            title="Reflections on Google Play"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#226E00] dark:focus-visible:outline-[#8FB87B]"
          >
            <img
              src={isDark ? '/assets/icon-play-dark.svg' : '/assets/icon-play-light.svg'}
              alt="Google Play Store"
              width={22}
              height={22}
            />
          </a>
          <a
            href="mailto:robinsaha434@gmail.com"
            aria-label="Email"
            title="robinsaha434@gmail.com"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#226E00] dark:focus-visible:outline-[#8FB87B]"
          >
            <img
              src={isDark ? '/assets/icon-mail-dark.svg' : '/assets/icon-mail-light.svg'}
              alt="Email"
              width={24}
              height={22}
            />
          </a>
        </footer>

        <div className="my-10 border-t border-[#DCE6D7] dark:border-[#222B1F]" />

        {/* Repository File Inspector */}
        <section id="files" className="scroll-mt-24 pb-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <h2 className="font-display text-xl font-semibold tracking-tight text-[#1B2418] dark:text-[#ECEBE4]">
              Profile Files
            </h2>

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

          <div className="mt-4 overflow-hidden rounded-md border border-[#C5D4BF] dark:border-[#2A3626]">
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
            <pre className="max-h-[420px] overflow-auto bg-[#F9FDF7] p-5 font-mono text-[12.5px] leading-relaxed text-[#1B2418] dark:bg-[#0F130E] dark:text-[#ECEBE4]">
              <code>{selectedFile.content}</code>
            </pre>
          </div>
        </section>
      </main>
    </div>
  );
}
