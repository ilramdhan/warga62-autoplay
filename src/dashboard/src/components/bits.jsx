// Potongan kecil yang dipakai banyak halaman. Status selalu = ikon + teks (warna tidak berdiri sendiri).
import { CircleAlertIcon, CircleCheckIcon, CircleDotIcon, TriangleAlertIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import Banners from '@/components/Banners';
import CountUp from '@/components/CountUp';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { control } from '@/lib/api';
import { MODE_LABEL, sameName, visibleName } from '@/lib/derive';
import { useRunner } from '@/lib/store';

export function StatusDot({ level, label, className = '' }) {
  const Icon = level === 'bad' ? CircleAlertIcon : level === 'warn' ? TriangleAlertIcon : CircleCheckIcon;
  const tone = level === 'bad' ? 'text-bad' : level === 'warn' ? 'text-warn' : 'text-ok';
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`}>
      <Icon className={`size-3.5 shrink-0 ${tone}`} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}

/** Titik identitas akun/pemain (warna seri). Dekoratif: nama selalu tertulis di sebelahnya. */
export function Swatch({ color, className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2 shrink-0 rounded-full ${className}`}
      style={{ background: color }}
    />
  );
}

/** Nama akun/pemain: nick di game (utama) + label profil & id pemain di meja sebagai keterangan. */
export function Who({ name, sub, className = '' }) {
  const { colorOf, accountOf, tb } = useRunner();
  const acc = accountOf(name);
  const nick = acc?.name ? visibleName(acc.name, acc.nick) : name;
  const pid = tb?.players?.find((p) => sameName(p.name, acc?.name ?? name))?.id;
  const label = [acc && nick !== acc.nick ? acc.nick : null, pid].filter(Boolean).join(' · ');
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <Swatch color={colorOf(name)} />
      <span className="truncate">{nick}</span>
      {label ? <span className="truncate text-xs text-muted-foreground">{label}</span> : null}
      {sub ? <span className="truncate text-muted-foreground">{sub}</span> : null}
    </span>
  );
}

export function ModeBadge({ mode }) {
  return (
    <Badge variant={mode === 'arena' || mode === 'achieve' ? 'brand' : 'secondary'}>
      {MODE_LABEL[mode] ?? mode ?? '–'}
    </Badge>
  );
}

export function RoleBadges({ roles }) {
  return roles.map((r) => (
    <Badge key={r} variant={r === 'utama' || r === 'kejar Negara' ? 'outline' : 'secondary'} className="font-normal">
      {r === 'kejar Negara' ? <CircleDotIcon data-icon="inline-start" aria-hidden="true" /> : null}
      {r}
    </Badge>
  ));
}

export function XpBar({ xp, xpNext, label }) {
  if (xp == null || !xpNext) return <span className="text-xs text-muted-foreground">XP belum terbaca</span>;
  const v = Math.min(100, Math.round((xp / xpNext) * 100));
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-muted-foreground">{label ?? 'XP ke level berikutnya'}</span>
        <span className="num">
          {xp.toLocaleString('id-ID')} / {xpNext.toLocaleString('id-ID')}
        </span>
      </div>
      <Progress value={v} aria-label={`${xp} dari ${xpNext} XP`} />
    </div>
  );
}

/** Angka KPI. Nilai numerik dihitung naik sekali (CountUp); teks apa adanya. */
export function Kpi({ title, value, format, hint, icon: Icon }) {
  const numeric = typeof value === 'number' && Number.isFinite(value);
  return (
    <Card className="gap-1">
      <CardHeader className="gap-0.5">
        <CardTitle className="flex items-center gap-1.5 text-sm font-normal text-muted-foreground">
          {Icon ? <Icon className="size-3.5" aria-hidden="true" /> : null}
          {title}
        </CardTitle>
        <p className="text-2xl font-semibold tracking-tight num">
          {numeric ? <CountUp to={value} duration={0.8} trigger="load" suffix={format ?? ''} /> : (value ?? '–')}
        </p>
      </CardHeader>
      {hint ? <CardContent className="text-xs text-muted-foreground">{hint}</CardContent> : null}
    </Card>
  );
}

const CMD = {
  pause: 'jeda bot',
  resume: 'lanjutkan bot',
  reload: 'muat ulang halaman',
  restart: 'restart browser',
  stop: 'paksa berhenti',
  stopAfterGame: 'berhenti setelah game',
  cancelStop: 'batalkan berhenti',
  applyConfig: 'terapkan pengaturan',
  start: 'mulai bot',
  stopBots: 'hentikan bot',
};

export async function sendControl(target, cmd) {
  const r = await control(target, cmd);
  const who = target === 'semua' ? 'semua akun' : target;
  if (r.ok) toast.success(`Terkirim: ${CMD[cmd] ?? cmd}`, { description: who });
  else toast.error(`Gagal (${r.status || 'jaringan'})`, { description: String(r.data) });
}

/**
 * Tombol kontrol runner. `confirm` = teks konfirmasi (AlertDialog) untuk aksi yang mengganggu game.
 */
export function ControlButton({ target, cmd, confirm, children, variant = 'outline', size = 'sm', icon: Icon }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    await sendControl(target, cmd);
    setBusy(false);
  };
  return (
    <>
      <Button variant={variant} size={size} disabled={busy} onClick={() => (confirm ? setOpen(true) : run())}>
        {Icon ? <Icon data-icon="inline-start" aria-hidden="true" /> : null}
        {children}
      </Button>
      {confirm ? (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{confirm.title}</AlertDialogTitle>
              <AlertDialogDescription>{confirm.body}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={run}>
                {confirm.action}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </>
  );
}

/** `banners`: true = semua spanduk (Ringkasan); selain itu hanya runner offline & akan berhenti (tetap penting). */
export function PageHeader({ title, description, actions, banners = false }) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-xl font-semibold">{title}</h1>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <Banners all={banners} />
    </>
  );
}
