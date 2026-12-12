'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Bell, ChevronDown, ChevronRight, CircleHelp, Copy, Keyboard, LogOut, Menu, Moon, Search, Settings, SquareTerminal, Sun, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getAccount } from '@/lib/api';
import { NAV } from '@/lib/nav';
import { Overlay, useShortcuts } from './ui';

const SHORTCUTS = [['/', 'Focus the filter box'], ['c', 'Create (hosted zone or record)'], ['r', 'Refresh the table'], ['t', 'Toggle dark mode'], ['Alt+S', 'Search Route 53 pages'], ['?', 'Show this help'], ['Esc', 'Close a dialog']];

function useDarkMode() {
  // null prevents the default light value from overwriting a saved dark preference
  // during the first client render/hydration.
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    const prefersDark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    setDark(prefersDark);
  }, []);

  useEffect(() => {
    if (dark === null) return;
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const syncTheme = (event: StorageEvent) => {
      if (event.key === 'theme') setDark(event.newValue === 'dark');
    };
    window.addEventListener('storage', syncTheme);
    return () => window.removeEventListener('storage', syncTheme);
  }, []);

  return [dark === true, () => setDark((current) => current !== true)] as const;
}

const Dots = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
    {[2, 9, 16].flatMap((x) => [2, 9, 16].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
  </svg>
);
const Divider = () => <span className="w-px h-6 bg-[#414d5c]" />;
const ALL_PAGES = NAV.flatMap((g) => g.items.map(([label, href]) => ({ label, href, group: g.title })));

/** Header search: jumps to a console page. Alt+S focuses it. */
function SearchBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); input.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const term = q.trim().toLowerCase();
  const results = term ? ALL_PAGES.filter((p) => `${p.group ?? ''} ${p.label}`.toLowerCase().includes(term)).slice(0, 8) : [];
  const go = (href: string) => { setQ(''); input.current?.blur(); router.push(href); };

  return (
    <div className="relative">
      <div className="flex items-center gap-2.5 h-9 w-[420px] max-w-[32vw] px-3 rounded-md border border-[#5f6b7a] bg-[#0f141a] text-[#d5dbdb] focus-within:border-white">
        <Search size={16} className="text-[#aab7b8] flex-shrink-0" />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Route 53 features and pages" aria-label="Search"
          onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) go(results[0].href); if (e.key === 'Escape') { setQ(''); input.current?.blur(); } }}
          className="flex-1 min-w-0 bg-transparent outline-none placeholder:text-[#aab7b8]" />
        <kbd className="px-1.5 py-0.5 text-xs rounded border border-[#5f6b7a] text-[#aab7b8] font-sans">Alt+S</kbd>
      </div>
      {term && (
        <div className="absolute inset-x-0 top-10 z-30 py-1 bg-aws-panel text-aws-text border border-aws-line rounded shadow-xl">
          {results.length ? results.map((r) => (
            <button key={r.href} onMouseDown={() => go(r.href)} className="w-full text-left px-4 py-2 hover:bg-aws-hover">
              {r.label}{r.group && <span className="ml-2 text-xs text-aws-muted">{r.group}</span>}
            </button>
          )) : <p className="px-4 py-2 text-aws-muted">No matching pages</p>}
        </div>
      )}
    </div>
  );
}

/** Account menu with the account ID and a sign-out action. */
function AccountMenu({ username, onSignOut }: { username: string; onSignOut: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const account = getAccount();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="relative">
      <button className="flex items-center gap-1.5" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        {username} @ {account} <ChevronDown size={16} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div role="menu" className="absolute right-0 top-10 z-20 w-[320px] bg-aws-panel text-aws-text border border-aws-line rounded shadow-xl">
            <div className="px-4 py-3 border-b border-aws-line">
              <p className="font-bold">{username}</p>
              <p className="text-xs text-aws-muted">IAM user</p>
            </div>
            <div className="flex items-center justify-between px-4 py-3 border-b border-aws-line">
              <span><span className="text-aws-muted">Account ID:</span> {account}</span>
              <button aria-label="Copy account ID" title="Copy account ID" className="text-aws-muted hover:text-aws-text"
                onClick={() => navigator.clipboard.writeText(account).then(() => toast.success('Account ID copied'))}><Copy size={15} /></button>
            </div>
            <button role="menuitem" disabled={busy} onClick={() => { setBusy(true); onSignOut(); }}
              className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-aws-hover disabled:opacity-60">
              <LogOut size={16} /> {busy ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Authenticated page frame: top bar, navigation, content, footer. */
export default function Shell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [dark, toggleDark] = useDarkMode();
  const [help, setHelp] = useState(false);
  const [nav, setNav] = useState(true);

  useShortcuts({ t: toggleDark, '?': () => setHelp(true) });
  useEffect(() => { if (!loading && !user) router.push('/login'); }, [user, loading, router]);

  if (loading || !user) return <div className="h-screen bg-aws-gray" />;

  return (
    <div className="h-screen flex flex-col">
  <header className="h-10 bg-aws-navy text-white flex items-center gap-4 px-4 flex-shrink-0 border-b border-[#3d4a5a]">
    <img
      src="/aws-logo-light.svg"
      alt="AWS"
      className="h-5 w-auto object-contain"
    />
        <span className="flex items-center gap-2 font-medium"><Dots /> Services</span>
        <SearchBox />
        <div className="flex-1" />
        <button onClick={() => setHelp(true)} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts"><Keyboard size={18} /></button>
        <button onClick={toggleDark} title="Toggle dark mode (t)" aria-label="Toggle dark mode">{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
        <Divider />
        <CircleHelp size={18} /><Bell size={18} /><Settings size={18} />
        <Divider />
        <span>Global</span>
        <Divider />
        <AccountMenu username={user.username} onSignOut={logout} />
      </header>

      <div className="flex flex-1 overflow-hidden">
        {!nav && (
          <div className="w-11 flex-shrink-0 bg-aws-panel border-r border-aws-line pt-4 flex items-start justify-center">
            <button className="h-8 w-8 flex items-center justify-center text-aws-muted hover:text-aws-text" onClick={() => setNav(true)} aria-label="Open navigation" title="Open navigation"><Menu size={20} /></button>
          </div>
        )}
        {nav && (
          <nav className="w-[260px] flex-shrink-0 overflow-y-auto bg-aws-panel border-r border-aws-line pb-6">
            <div className="flex items-center justify-between px-6 pt-4 pb-3">
              <Link href="/hosted-zones" className="text-xl font-bold">Route 53</Link>
              <button onClick={() => setNav(false)} aria-label="Close navigation" className="text-aws-muted"><X size={18} /></button>
            </div>
            {NAV.map((g, i) => {
              const links = g.items.map(([label, href]) => (
                <Link key={href} href={href} className={`nav-link ${g.title ? '' : '!pl-6'} ${path === href || path.startsWith(href + '/') ? 'active' : ''}`}>{label}</Link>
              ));
              return g.title ? (
                <details key={i} open className="mb-1">
                  <summary className="nav-group-summary list-none cursor-pointer px-6 py-1.5 font-bold [&::-webkit-details-marker]:hidden" aria-label={`${g.title} navigation`}>
                    <ChevronRight size={13} className="nav-chevron mr-1.5 shrink-0 transition-transform duration-150" aria-hidden="true" />{g.title}
                  </summary>
                  {links}
                </details>
              ) : <div key={i} className="mb-1">{links}</div>;
            })}
          </nav>
        )}
        <main className="flex-1 overflow-auto p-5 min-w-0">{children}</main>
      </div>

      <footer className="h-6 bg-aws-navy text-[#d5dbdb] text-xs flex items-center gap-5 px-5 flex-shrink-0">
        <span className="flex items-center gap-1.5 text-white"><SquareTerminal size={15} /> CloudShell</span><b className="text-white">Feedback</b>
        <div className="flex-1" />
        <span>© {new Date().getFullYear()}, Amazon Web Services, Inc. or its affiliates.</span><span>Privacy</span><span>Terms</span><span>Cookie preferences</span>
      </footer>

      {help && (
        <Overlay title="Keyboard shortcuts" size="sm" onClose={() => setHelp(false)} footer={<button className="btn-primary" onClick={() => setHelp(false)}>Close</button>}>
          <div className="modal-body !gap-2">
            {SHORTCUTS.map(([k, d]) => (
              <div key={k} className="flex items-center gap-3"><kbd className="min-w-[34px] text-center px-2 py-0.5 border border-aws-border rounded-sm bg-aws-panel2 font-mono text-xs">{k}</kbd><span>{d}</span></div>
            ))}
          </div>
        </Overlay>
      )}
    </div>
  );
}
