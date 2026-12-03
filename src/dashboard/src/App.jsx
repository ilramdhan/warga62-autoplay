// Kerangka: sidebar navigasi (hash route), bar atas dengan kesehatan runner + kontrol global, spanduk masalah.
import {
  AwardIcon,
  BellIcon,
  BellOffIcon,
  CircleStopIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
  RotateCwIcon,
  Settings2Icon,
  SunIcon,
  TableIcon,
  UsersIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { StatusDot, sendControl } from '@/components/bits';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { hhmm } from '@/lib/api';
import { worst } from '@/lib/derive';
import { RunnerProvider, useRunner } from '@/lib/store';
import Akun from '@/pages/Akun';
import Meja from '@/pages/Meja';
import Pencapaian from '@/pages/Pencapaian';
import Pengaturan from '@/pages/Pengaturan';
import Riwayat from '@/pages/Riwayat';
import Ringkasan from '@/pages/Ringkasan';

const PAGES = [
  { id: 'ringkasan', title: 'Ringkasan', icon: LayoutDashboardIcon, Page: Ringkasan },
  { id: 'akun', title: 'Akun', icon: UsersIcon, Page: Akun },
  { id: 'meja', title: 'Meja', icon: TableIcon, Page: Meja },
  { id: 'pencapaian', title: 'Pencapaian', icon: AwardIcon, Page: Pencapaian },
  { id: 'riwayat', title: 'Riwayat & log', icon: HistoryIcon, Page: Riwayat },
  { id: 'pengaturan', title: 'Pengaturan', icon: Settings2Icon, Page: Pengaturan },
];

const routeOf = () => {
  const [page, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  return { page: PAGES.some((p) => p.id === page) ? page : 'ringkasan', arg: decodeURIComponent(rest.join('/')) };
};

export function useRoute() {
  const [route, setRoute] = useState(routeOf);
  useEffect(() => {
    const on = () => setRoute(routeOf());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('w62:theme', next ? 'dark' : 'light');
    } catch {}
    setDark(next);
  };
  return [dark, toggle];
}

function Brand() {
  return (
    <div className="flex items-center gap-2 px-2 py-1.5">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" className="shrink-0">
        <rect x="1" y="1" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="10" cy="10" r="3.5" fill="var(--brand)" />
      </svg>
      <span className="truncate text-sm font-semibold group-data-[collapsible=icon]:hidden">Warga62 Runner</span>
    </div>
  );
}

function Nav({ page }) {
  const { accounts, issues, achievements, running } = useRunner();
  const { isMobile, setOpenMobile } = useSidebar();
  const bad = accounts.filter((a) => worst(issues.get(a.nick) ?? []) !== 'ok').length;
  const focus = achievements?.plan?.focus?.length ?? 0;
  const badge = { akun: bad || null, meja: running ? 'live' : null, pencapaian: focus ? `${focus} fokus` : null };
  return (
    <SidebarMenu>
      {PAGES.map((p) => (
        <SidebarMenuItem key={p.id}>
          <SidebarMenuButton
            asChild
            isActive={page === p.id}
            tooltip={p.title}
            onClick={() => isMobile && setOpenMobile(false)}
          >
            <a href={`#${p.id}`} aria-current={page === p.id ? 'page' : undefined}>
              <p.icon aria-hidden="true" />
              <span>{p.title}</span>
            </a>
          </SidebarMenuButton>
          {badge[p.id] ? (
            <SidebarMenuBadge className={p.id === 'akun' ? 'text-warn' : 'text-muted-foreground'}>
              {badge[p.id]}
              {p.id === 'akun' ? <span className="sr-only"> akun perlu perhatian</span> : null}
            </SidebarMenuBadge>
          ) : null}
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

/** Ringkas: kesehatan semua akun. */
function Health() {
  const { accounts, issues, offline, offlineSince, loaded } = useRunner();
  if (offline) return <StatusDot level="bad" label={`Runner tidak terjangkau sejak ${hhmm(offlineSince)}`} />;
  if (!loaded) return <span className="text-muted-foreground">Memuat…</span>;
  const lv = accounts.map((a) => worst(issues.get(a.nick) ?? []));
  const bad = lv.filter((x) => x === 'bad').length;
  const warn = lv.filter((x) => x === 'warn').length;
  const label = bad
    ? `${bad} akun bermasalah`
    : warn
      ? `${warn} akun perlu perhatian`
      : accounts.length
        ? 'Semua akun berjalan'
        : 'Belum ada akun';
  const dot = <StatusDot level={bad ? 'bad' : warn ? 'warn' : 'ok'} label={label} />;
  return bad || warn ? (
    <a href="#ringkasan" className="rounded-sm hover:underline">
      {dot}
    </a>
  ) : (
    dot
  );
}

function GlobalControls() {
  const { st, running } = useRunner();
  const [ask, setAsk] = useState(null);
  const busy = running ? ' Game sedang berjalan; akun yang restart bisa dianggap AFK sebentar.' : '';
  const confirmations = {
    restart: {
      title: 'Restart browser semua akun?',
      body: `Semua browser ditutup lalu dibuka ulang.${busy}`,
      action: 'Restart semua',
    },
    stopBots: {
      title: 'Hentikan semua bot sekarang?',
      body: `Browser bot ditutup, dashboard tetap jalan. Tekan "Mulai bot" untuk main lagi.${busy}`,
      action: 'Hentikan bot',
    },
    stop: {
      title: 'Tutup runner & dashboard?',
      body: 'Runner dan dashboard langsung berhenti. Game yang sedang berjalan ditinggal; akun bisa dianggap AFK atau keluar.',
      action: 'Tutup semua',
    },
  };
  const run = (cmd) => (confirmations[cmd] ? setAsk(cmd) : sendControl('semua', cmd));
  const n = st?.roster?.length ?? 0;
  return (
    <>
      {st?.idle ? (
        <Button size="sm" onClick={() => sendControl('semua', 'start')} disabled={!n}>
          <PlayIcon data-icon="inline-start" aria-hidden="true" />
          Mulai bot ({n} akun)
        </Button>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            <CircleStopIcon data-icon="inline-start" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Kontrol runner</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel>Semua akun</DropdownMenuLabel>
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => run('pause')}>
              <PauseIcon aria-hidden="true" />
              Jeda bot
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run('resume')}>
              <PlayIcon aria-hidden="true" />
              Lanjutkan bot
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run('reload')}>
              <RotateCwIcon aria-hidden="true" />
              Muat ulang halaman game
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => run('restart')}>
              <RotateCwIcon aria-hidden="true" />
              Restart browser…
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Berhenti</DropdownMenuLabel>
          <DropdownMenuGroup>
            {st?.stopPending ? (
              <DropdownMenuItem onSelect={() => run('cancelStop')}>Batalkan berhenti</DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => run('stopAfterGame')}>
                Hentikan bot setelah game selesai
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => run('stopBots')}>Hentikan bot sekarang…</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => run('stop')}>
              Tutup runner &amp; dashboard…
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={Boolean(ask)} onOpenChange={(o) => !o && setAsk(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmations[ask]?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirmations[ask]?.body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => sendControl('semua', ask)}>
              {confirmations[ask]?.action}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const NOTIF_KEY = 'w62:notif';
const notifAllowed = () => {
  try {
    return localStorage.getItem(NOTIF_KEY) === '1' && Notification.permission === 'granted';
  } catch {
    return false;
  }
};

/** Judul tab = jumlah akun bermasalah; notifikasi browser sekali per masalah serius baru (opsional). */
function useAlerts() {
  const { accounts, issues } = useRunner();
  const [on, setOn] = useState(notifAllowed);
  const seen = useRef(new Set());
  useEffect(() => {
    const bad = accounts.filter((a) => worst(issues.get(a.nick) ?? []) === 'bad').length;
    document.title = bad ? `(${bad}) Warga62 Runner` : 'Warga62 Runner';
    const live = new Set();
    for (const a of accounts) {
      for (const [lvl, text] of issues.get(a.nick) ?? []) {
        if (lvl !== 'bad' && !text.startsWith('diam')) continue;
        const k = `${a.nick}|${text.replace(/\d+/g, '#')}`;
        live.add(k);
        if (seen.current.has(k)) continue;
        seen.current.add(k);
        if (on && notifAllowed()) new Notification(`Warga62: ${a.nick}`, { body: text, tag: k });
      }
    }
    for (const k of seen.current) if (!live.has(k)) seen.current.delete(k);
  }, [accounts, issues, on]);
  const supported = typeof Notification !== 'undefined';
  const toggle = async () => {
    if (on) {
      try {
        localStorage.setItem(NOTIF_KEY, '0');
      } catch {}
      return setOn(false);
    }
    if ((await Notification.requestPermission()) !== 'granted') return setOn(false);
    try {
      localStorage.setItem(NOTIF_KEY, '1');
    } catch {}
    setOn(true);
  };
  return { supported, on, toggle };
}

function TopBar({ title }) {
  const [dark, toggleTheme] = useTheme();
  const alerts = useAlerts();
  const { st } = useRunner();
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <SidebarTrigger className="-ml-1" aria-label="Buka/tutup navigasi" />
      <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
      <span className="truncate text-sm font-medium">{title}</span>
      <span className="ml-3 hidden min-w-0 text-sm text-muted-foreground md:flex" role="status" aria-live="polite">
        <Health />
      </span>
      {st ? (
        <span className="ml-3 hidden text-xs text-muted-foreground lg:inline">
          aktif {Math.floor((st.now - st.startedAt) / 3600000)} j{' '}
          {Math.floor(((st.now - st.startedAt) % 3600000) / 60000)} mnt
        </span>
      ) : null}
      <div className="ml-auto flex items-center gap-1.5">
        {alerts.supported ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={alerts.toggle}
            aria-pressed={alerts.on}
            aria-label={alerts.on ? 'Matikan notifikasi' : 'Aktifkan notifikasi'}
            title={
              alerts.on
                ? 'Notifikasi browser aktif (klik untuk matikan)'
                : 'Notifikasi browser mati (klik untuk aktifkan)'
            }
          >
            {alerts.on ? <BellIcon aria-hidden="true" /> : <BellOffIcon aria-hidden="true" />}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={dark ? 'Pakai tema terang' : 'Pakai tema gelap'}
        >
          {dark ? <SunIcon aria-hidden="true" /> : <MoonIcon aria-hidden="true" />}
        </Button>
        <GlobalControls />
      </div>
    </header>
  );
}

function Shell() {
  const { page, arg } = useRoute();
  const current = PAGES.find((p) => p.id === page);
  const main = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    main.current?.focus({ preventScroll: true });
  }, [page]);
  return (
    <SidebarProvider>
      <a
        href="#konten"
        onClick={(e) => (e.preventDefault(), main.current?.focus())}
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Lompat ke konten
      </a>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <Brand />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <Nav page={page} />
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="px-4 pb-3 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          Hanya 127.0.0.1. Dashboard tidak pernah menekan tombol game.
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <TopBar title={current.title} />
        <main
          id="konten"
          ref={main}
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 p-4 outline-none md:p-6"
        >
          <current.Page arg={arg} />
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function App() {
  return (
    <RunnerProvider>
      <TooltipProvider delayDuration={300}>
        <Shell />
        <Toaster position="bottom-right" />
      </TooltipProvider>
    </RunnerProvider>
  );
}
