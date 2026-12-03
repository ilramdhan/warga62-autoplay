// Pengaturan: GET/POST /api/config. Validasi akhir di server (sama seperti saat runner start).
import { CircleAlertIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  CASH_OPTIONS,
  DEFAULT_CONFIG,
  DIFFICULTIES,
  MAPS,
  MODES,
  PLAYER_OPTIONS,
  ROOM_MODES,
  ROUND_OPTIONS,
  TEMPOS,
} from '@core/config.js';
import { PageHeader, Swatch, sendControl } from '@/components/bits';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getJson, post } from '@/lib/api';
import { MODE_LABEL, visibleName } from '@/lib/derive';
import { useRunner } from '@/lib/store';

const title = (s) => String(s).replace(/(^|-)(\w)/g, (_, a, b) => (a ? ' ' : '') + b.toUpperCase());
const ROOM = [
  [
    'access',
    'Akses room',
    [
      ['privat', 'Privat'],
      ['teman', 'Teman'],
    ],
    'Publik tidak tersedia dari dashboard.',
  ],
  ['mode', 'Mode', ROOM_MODES.map((v) => [v, title(v)])],
  ['rounds', 'Batas ronde', ROUND_OPTIONS.map((v) => [v, `${v} ronde`]), 'Hanya untuk mode Ronde.'],
  ['difficulty', 'Tingkat kesulitan', DIFFICULTIES.map((v) => [v, title(v)])],
  ['startingCash', 'Modal awal', CASH_OPTIONS.map((v) => [v, `Rp${v} jt`])],
  ['maxPlayers', 'Maksimal pemain', PLAYER_OPTIONS.map((v) => [v, `${v} orang`])],
  ['tempo', 'Tempo', TEMPOS.map((v) => [v, title(v)])],
  ['map', 'Peta', MAPS.map((v) => [v, title(v)])],
];

function formOf(raw) {
  const accs = raw.accounts ?? [];
  const smart = raw.smartAccounts ?? [];
  const room = { ...DEFAULT_CONFIG.room, ...raw.room };
  if (!['privat', 'teman'].includes(room.access)) room.access = 'privat';
  return {
    room,
    modes: Object.fromEntries(
      accs.map((a) => [a, raw.accountModes?.[a] ?? (smart.includes(a) ? 'arena' : (raw.mode ?? 'grind'))]),
    ),
    hostName: raw.hostName ?? accs[0],
    roster: raw.roster ?? accs,
    winnerName: raw.winnerName ?? accs[0],
    minStart: String(raw.timing?.minStartPlayers ?? 2),
    showWindows: raw.headless === false,
  };
}

function Choice({ id, value, options, onChange, label }) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(options.find(([o]) => String(o) === v)[0])}>
      <SelectTrigger id={id} className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map(([v, t]) => (
            <SelectItem key={v} value={String(v)}>
              {t}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

export default function Pengaturan() {
  const { accounts, st, colorOf } = useRunner();
  const [raw, setRaw] = useState(null);
  const [f, setF] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loadErr, setLoadErr] = useState(false);

  const load = async () => {
    try {
      const r = await getJson('/api/config');
      setRaw(r);
      setF(formOf(r));
      setDirty(false);
      setLoadErr(false);
    } catch {
      setLoadErr(true);
    }
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const warn = (e) => dirty && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (loadErr) {
    return (
      <Alert variant="bad">
        <CircleAlertIcon aria-hidden="true" />
        <AlertTitle>Gagal memuat pengaturan</AlertTitle>
        <AlertDescription>
          Runner tidak terjangkau.{' '}
          <button type="button" className="underline" onClick={load}>
            Coba lagi
          </button>
        </AlertDescription>
      </Alert>
    );
  }
  if (!f) return <Skeleton className="h-[480px] rounded-xl" />;

  const accs = raw.accounts ?? [];
  const set = (patch) => {
    setF((x) => ({ ...x, ...patch }));
    setDirty(true);
  };
  const setRoom = (k, v) => set({ room: { ...f.room, [k]: v } });
  // Preset 1 bot: bot = akun bot sekarang (host bila host ikut main). Tamu: host pindah ke akun manual pertama.
  const solo = (asHost) => {
    const bot = f.roster.includes(f.hostName) ? f.hostName : (f.roster[0] ?? accs[0]);
    const manualHost = f.hostName !== bot ? f.hostName : accs.find((a) => a !== bot);
    set({
      roster: [bot],
      hostName: asHost ? bot : manualHost,
      modes: { ...f.modes, [bot]: f.modes[bot] === 'grind' ? 'arena' : f.modes[bot] },
      minStart: String(f.room.maxPlayers ?? 8),
    });
  };
  const minN = Number(f.minStart);
  const minBad = !/^\d+$/.test(f.minStart.trim()) || minN < 2 || minN > 8;
  const anyGrind = accs.some((a) => f.modes[a] === 'grind');
  const stale = accounts.filter((a) => a.stale).length;

  const save = async (e) => {
    e.preventDefault();
    if (minBad) return document.getElementById('min-start')?.focus();
    setBusy(true);
    setErrors([]);
    const body = {
      room: f.room,
      modes: f.modes,
      hostName: f.hostName,
      roster: accs.filter((a) => f.roster.includes(a)),
      winnerName: f.winnerName,
      timing: { minStartPlayers: minN },
      headless: !f.showWindows,
    };
    const r = await post('/api/config', body);
    setBusy(false);
    if (!r.ok) {
      setErrors(r.data?.errors ?? [`Gagal (${r.status || 'jaringan'}): ${r.data}`]);
      toast.error('Tidak disimpan', { description: 'Periksa pesan di atas formulir.' });
      return;
    }
    const hostChanged = body.hostName !== raw.hostName;
    await load();
    const notes = r.data?.notes ?? [];
    toast.success('Tersimpan ke runner.config.json', {
      description: [
        hostChanged
          ? 'Host berganti: semua akun perlu restart supaya berlaku.'
          : 'Berlaku setelah akun yang berubah di-restart.',
        ...notes,
      ].join(' '),
    });
  };

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <PageHeader
        title="Pengaturan"
        description="Disimpan ke runner.config.json. Game yang sedang berjalan tidak diubah; akun yang berubah ditandai perlu restart lalu diterapkan di antara game."
      />
      {errors.length ? (
        <Alert variant="bad">
          <CircleAlertIcon aria-hidden="true" />
          <AlertTitle>Tidak disimpan</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {errors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <Card className="pb-0">
        <CardHeader>
          <CardTitle>Akun</CardTitle>
          <CardDescription>
            Centang akun yang ikut main. Nick dibaca otomatis dari game. Akun yang tidak dicentang tetap dianggap akun
            sendiri oleh pengaman. Host boleh akun yang kamu mainkan manual (tidak dicentang): bot menunggu undangannya.
            Ganti host = semua akun di-restart.
          </CardDescription>
          <div className="flex flex-wrap items-center gap-2 pt-2" role="group" aria-label="Preset akun">
            <span className="text-sm text-muted-foreground">Preset:</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => set({ roster: [...accs], hostName: accs.includes(f.hostName) ? f.hostName : accs[0] })}
            >
              Semua akun bot ({accs.length} jendela)
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => solo(true)}>
              1 bot jadi host
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => solo(false)}>
              1 bot jadi tamu
            </Button>
            <span className="text-sm text-muted-foreground">
              {f.roster.length} bot
              {f.showWindows || st?.forceHeadful ? ` = ${f.roster.length} jendela` : ' (tanpa jendela)'}
              {f.roster.includes(f.hostName)
                ? ` · host ${f.hostName} (bot membuat room)`
                : ` · host ${f.hostName} dimainkan manual (bot menunggu undangan)`}
            </span>
          </div>
          <Field orientation="horizontal" className="pt-3">
            <Switch
              id="show-windows"
              checked={f.showWindows || Boolean(st?.forceHeadful)}
              disabled={Boolean(st?.forceHeadful)}
              onCheckedChange={(v) => set({ showWindows: v })}
            />
            <FieldContent>
              <FieldLabel htmlFor="show-windows">Tampilkan jendela browser bot</FieldLabel>
              <FieldDescription>
                {st?.forceHeadful
                  ? 'Runner dijalankan dengan --headful: jendela selalu tampil.'
                  : 'Nyala: gameplay bot terlihat di jendela Chromium (screenshot dashboard dimatikan supaya jendela tidak berkedip). Mati: tanpa jendela, pantau lewat screenshot di dashboard. Berlaku saat Mulai bot / restart akun.'}
              </FieldDescription>
            </FieldContent>
          </Field>
        </CardHeader>
        <RadioGroup value={f.hostName} onValueChange={(v) => set({ hostName: v })} aria-label="Host" asChild>
          <div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16 pl-4 sm:w-24">
                    <span className="sm:hidden">Main</span>
                    <span className="hidden sm:inline">Ikut main</span>
                  </TableHead>
                  <TableHead>Profil</TableHead>
                  <TableHead className="hidden sm:table-cell">Nick di game</TableHead>
                  <TableHead className="w-36 sm:w-48">Mode</TableHead>
                  <TableHead className="w-16 pr-4 text-center">Host</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accs.map((a) => {
                  const nick = raw.nicks?.[a];
                  return (
                    <TableRow key={a}>
                      <TableCell className="pl-4">
                        <Checkbox
                          className="size-5"
                          checked={f.roster.includes(a)}
                          onCheckedChange={(c) =>
                            set({ roster: c ? [...f.roster, a] : f.roster.filter((x) => x !== a) })
                          }
                          aria-label={`Ikut main: ${a}`}
                        />
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2 font-medium">
                          <Swatch color={colorOf(a)} />
                          {a}
                        </span>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">
                        {nick ? visibleName(nick, a) : 'belum terbaca'}
                      </TableCell>
                      <TableCell>
                        {f.roster.includes(a) ? (
                          <Choice
                            value={f.modes[a]}
                            options={MODES.map((m) => [m, MODE_LABEL[m]])}
                            onChange={(v) => set({ modes: { ...f.modes, [a]: v } })}
                            label={`Mode ${a}`}
                          />
                        ) : (
                          <span className="text-sm text-muted-foreground">Main manual</span>
                        )}
                      </TableCell>
                      <TableCell className="pr-4 text-center">
                        <RadioGroupItem value={a} aria-label={`Host: ${a}`} className="size-5" />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </RadioGroup>
        {anyGrind ? (
          <CardContent className="border-t py-4">
            <Field className="max-w-sm">
              <FieldLabel htmlFor="winner">Pemenang (grinding)</FieldLabel>
              <Choice
                id="winner"
                value={f.winnerName}
                options={accs.map((a) => [a, a])}
                onChange={(v) => set({ winnerName: v })}
              />
              <FieldDescription>Akun yang dibiarkan menang di room grinding XP.</FieldDescription>
            </Field>
          </CardContent>
        ) : null}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Room</CardTitle>
          <CardDescription>Dipasang host lewat tombol Atur saat membuat room berikutnya.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            {ROOM.filter(([k]) => k !== 'rounds' || f.room.mode === 'ronde').map(([k, label, options, help]) => (
              <Field key={k}>
                <FieldLabel htmlFor={`room-${k}`}>{label}</FieldLabel>
                <Choice id={`room-${k}`} value={f.room[k]} options={options} onChange={(v) => setRoom(k, v)} />
                {help ? <FieldDescription>{help}</FieldDescription> : null}
              </Field>
            ))}
          </FieldGroup>
          <FieldGroup className="mt-6 grid gap-4 md:grid-cols-2">
            <Field orientation="horizontal">
              <Switch id="awards" checked={Boolean(f.room.awards)} onCheckedChange={(v) => setRoom('awards', v)} />
              <FieldContent>
                <FieldLabel htmlFor="awards">Malam penghargaan</FieldLabel>
                <FieldDescription>Tampilkan penghargaan di akhir game.</FieldDescription>
              </FieldContent>
            </Field>
            <Field orientation="horizontal">
              <Switch
                id="auto-ach"
                checked={Boolean(f.room.autoByAchievement)}
                onCheckedChange={(v) => setRoom('autoByAchievement', v)}
              />
              <FieldContent>
                <FieldLabel htmlFor="auto-ach">Atur room menurut pencapaian</FieldLabel>
                <FieldDescription>Host menyesuaikan room dengan target pencapaian.</FieldDescription>
              </FieldContent>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mulai game</CardTitle>
        </CardHeader>
        <CardContent>
          <Field data-invalid={minBad || undefined} className="max-w-xs">
            <FieldLabel htmlFor="min-start">Minimal pemain untuk mulai</FieldLabel>
            <Input
              id="min-start"
              inputMode="numeric"
              value={f.minStart}
              aria-invalid={minBad || undefined}
              onChange={(e) => set({ minStart: e.target.value })}
            />
            {minBad ? (
              <FieldError>Isi angka bulat 2 sampai 8.</FieldError>
            ) : (
              <FieldDescription>Host menunggu sampai sebanyak ini (2–8).</FieldDescription>
            )}
          </Field>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <Button type="submit" disabled={busy || !dirty}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </Button>
        {dirty ? (
          <Button type="button" variant="ghost" onClick={() => (setF(formOf(raw)), setDirty(false), setErrors([]))}>
            Batalkan perubahan
          </Button>
        ) : null}
        {stale && !st?.applyPending ? (
          <Button type="button" variant="outline" onClick={() => sendControl('semua', 'applyConfig')}>
            Terapkan ke {stale} akun (di antara game)
          </Button>
        ) : null}
        <span className="text-sm text-muted-foreground" role="status">
          {dirty
            ? 'Ada perubahan yang belum disimpan.'
            : st?.applyPending
              ? 'Menunggu game selesai untuk menerapkan pengaturan.'
              : stale
                ? `${stale} akun menunggu pengaturan baru diterapkan.`
                : 'Semua akun memakai pengaturan terbaru.'}
        </span>
      </div>
    </form>
  );
}
