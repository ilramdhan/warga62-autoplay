// Akun: tabel semua akun (pilih satu) + detail akun terpilih (status bot, profil, misi, statistik, riwayat match, log).
import { ImageOffIcon, MaximizeIcon, PauseIcon, PlayIcon, RotateCwIcon } from 'lucide-react';
import { useState } from 'react';
import { ControlButton, ModeBadge, PageHeader, RoleBadges, StatusDot, Who, XpBar } from '@/components/bits';
import { NoData } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ago, dec, rp } from '@/lib/api';
import { rankNow, rolesOf, statusOf, visibleName } from '@/lib/derive';
import { useRunner } from '@/lib/store';

const STAT_LABEL = [
  ['games', 'Game'],
  ['juara2', 'Warga terbaik'],
  ['finishRate', 'Selesai', (v) => `${v}%`],
  ['forfeits', 'Kabur'],
  ['bankrupt', 'Bangkrut'],
  ['jailed', 'Masuk Lapas'],
  ['doubles', 'Dadu kembar'],
  ['takeovers', 'Ambil alih'],
  ['rentReceived', 'Sewa diterima', rp],
  ['paidToState', 'Setor ke Negara', rp],
];

function Facts({ rows }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {rows
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 break-words">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

function Screen({ a }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const { st } = useRunner();
  // Screenshot diperbarui runner tiap beberapa detik; muat ulang tiap ~6 dtk (bukan tiap poll 2 dtk).
  const src = `/shot/${encodeURIComponent(a.nick)}.jpg?t=${Math.floor((st?.now ?? 0) / 6000)}`;
  if (!a.hasShot || broken) {
    return (
      <div className="flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
        <ImageOffIcon className="size-4" aria-hidden="true" />
        Screenshot belum ada (diambil selama dashboard terbuka)
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative block w-full overflow-hidden rounded-lg border"
        aria-label={`Perbesar layar ${a.nick}`}
      >
        <img
          src={src}
          alt={`Layar game ${a.nick}`}
          onError={() => setBroken(true)}
          className="aspect-[16/10] w-full bg-muted object-cover"
        />
        <span className="absolute right-2 bottom-2 rounded-md bg-background/90 p-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <MaximizeIcon className="size-4" aria-hidden="true" />
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>Layar {a.nick}</DialogTitle>
            <DialogDescription>Diperbarui tiap beberapa detik selama dashboard terbuka.</DialogDescription>
          </DialogHeader>
          <img src={src} alt={`Layar game ${a.nick}, ukuran penuh`} className="w-full rounded-md border" />
        </DialogContent>
      </Dialog>
    </>
  );
}

function Overview({ a, p }) {
  const { tb, st } = useRunner();
  const s = a.status ?? {};
  const ins = s.insight?.me;
  const last = (s.decisions ?? []).at(-1);
  const seat = tb?.players?.find((x) => x.name?.toLowerCase() === (a.name || a.nick).toLowerCase());
  const pos = seat && !seat.bankrupt ? rankNow(tb.players).indexOf(seat) + 1 : null;
  const g = a.games ?? {};
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="flex flex-col gap-4">
        <Screen a={a} />
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 lg:grid-cols-2">
          {[
            ['Posisi kini', seat ? (seat.bankrupt ? 'bangkrut' : `#${pos}`) : '–', seat ? rp(seat.netWorth) : null],
            ['Game sesi ini', g.played ?? 0, g.wins ? `${g.wins} menang` : null],
            ['Rata² peringkat', g.ranked ? dec(g.rankSum / g.ranked) : '–', null],
            [
              'Game terakhir',
              g.last?.rank ? `#${g.last.rank}/${g.last.of}` : '–',
              g.last ? ago(st.now - g.last.ts) : null,
            ],
          ].map(([k, v, sub]) => (
            <div key={k} className="border-l pl-3">
              <div className="text-xs text-muted-foreground">{k}</div>
              <div className="mt-1 text-lg font-semibold num">{v}</div>
              {sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-4">
        <Facts
          rows={[
            ['Bot', [statusOf(a, [])[1], s.reason && `alasan: ${s.reason}`].filter(Boolean).join(' · ')],
            ['Keputusan', last && `${last.label}${last.reason ? ` — ${last.reason}` : ''}`],
            ['Aksi terakhir', s.lastAction?.msg],
            ['Halaman', a.path],
            [
              'Level',
              p?.level != null
                ? `${p.level} · ${p.job ?? ''}`
                : a.profile
                  ? `${a.profile.level} · ${a.profile.job}`
                  : null,
            ],
          ]}
        />
        {p ? <XpBar xp={p.xp} xpNext={p.xpNext} /> : null}
        {ins ? (
          <div className="rounded-lg border p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">Insight</span>
              <Badge variant={ins.stance === 'bertahan' ? 'warn' : ins.stance === 'agresif' ? 'brand' : 'secondary'}>
                {ins.stance}
              </Badge>
              {ins.vsNegara ? <Badge variant="outline">{ins.vsNegara}</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{ins.stanceWhy}</p>
            <Facts
              rows={[
                ['Kas', rp(ins.cash)],
                ['Cadangan', rp(ins.reserve)],
                ['Risiko sewa 2 giliran', rp(ins.exposure)],
                ['Utang', ins.loanDebt ? rp(ins.loanDebt) : null],
              ]}
            />
          </div>
        ) : null}
        {(s.decisions ?? []).length > 1 ? (
          <div>
            <h3 className="mb-2 text-sm font-medium">Keputusan terakhir</h3>
            <ol className="flex flex-col gap-1 text-sm">
              {[...s.decisions]
                .reverse()
                .slice(0, 6)
                .map((d, i) => (
                  <li key={`${d.ts}-${i}`} className="flex gap-3">
                    <time className="w-12 shrink-0 text-xs text-muted-foreground num">
                      {new Date(d.ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </time>
                    <span className="min-w-0">
                      {d.label}
                      {d.reason ? <span className="text-muted-foreground"> — {d.reason}</span> : null}
                    </span>
                  </li>
                ))}
            </ol>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Missions({ p }) {
  const ms = p?.missions ?? [];
  const stats = p?.stats ?? {};
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">Kerja Bakti minggu ini</h3>
        {!ms.length ? (
          <NoData title="Misi belum terbaca">Bot membaca halaman profil secara berkala.</NoData>
        ) : (
          <ul className="flex flex-col gap-3">
            {ms.map((m, i) => (
              <li key={`${m.name}-${i}`} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className={m.done ? 'text-muted-foreground line-through' : ''}>{m.name ?? 'Misi'}</span>
                  <span className="shrink-0 text-xs num">
                    {m.done ? <StatusDot level="ok" label="selesai" /> : m.total ? `${m.progress ?? 0}/${m.total}` : ''}
                  </span>
                </div>
                {m.total && !m.done ? (
                  <Progress value={Math.round(((m.progress ?? 0) / m.total) * 100)} aria-label={m.name ?? 'misi'} />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">Statistik profil</h3>
        {!Object.keys(stats).length ? (
          <NoData title="Statistik belum terbaca" />
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3">
              {STAT_LABEL.filter(([k]) => stats[k] != null).map(([k, label, f]) => (
                <div key={k} className="bg-card p-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 font-semibold num">{f ? f(stats[k]) : stats[k].toLocaleString('id-ID')}</dd>
                </div>
              ))}
            </dl>
            {['perMap', 'perDifficulty'].map((k) =>
              stats[k] && Object.keys(stats[k]).length ? (
                <div key={k}>
                  <h4 className="mb-1 text-xs font-normal text-muted-foreground">
                    {k === 'perMap' ? 'Per peta' : 'Per tingkat'}
                  </h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{k === 'perMap' ? 'Peta' : 'Tingkat'}</TableHead>
                        <TableHead className="text-right">Game</TableHead>
                        <TableHead className="text-right">Warga terbaik</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {Object.entries(stats[k]).map(([name, v]) => (
                        <TableRow key={name}>
                          <TableCell>{name}</TableCell>
                          <TableCell className="text-right num">{v.games}</TableCell>
                          <TableCell className="text-right num">{v.juara2}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : null,
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Matches({ p }) {
  const h = p?.history ?? [];
  if (!h.length) return <NoData title="Riwayat match belum terbaca">Diambil dari halaman profil game.</NoData>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Hasil</TableHead>
          <TableHead>Peta</TableHead>
          <TableHead className="hidden sm:table-cell">Tingkat</TableHead>
          <TableHead className="text-right">Pemain</TableHead>
          <TableHead className="text-right">Ronde</TableHead>
          <TableHead className="text-right">XP</TableHead>
          <TableHead className="hidden md:table-cell">Piala</TableHead>
          <TableHead className="text-right">Tanggal</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {h.map((m, i) => (
          <TableRow key={i}>
            <TableCell>
              <span className="flex items-center gap-2">
                <span className="num">{m.forfeited ? 'kabur' : m.rank ? `Juara ${m.rank}` : '–'}</span>
                {m.best === 'negara' ? <Badge variant="brand">Kalahkan Negara</Badge> : null}
                {m.best === 'warga' ? <Badge variant="secondary">Warga terbaik</Badge> : null}
              </span>
            </TableCell>
            <TableCell>{m.map ?? '–'}</TableCell>
            <TableCell className="hidden sm:table-cell">{m.difficulty ?? '–'}</TableCell>
            <TableCell className="text-right num">{m.players ?? '–'}</TableCell>
            <TableCell className="text-right num">{m.rounds ?? '–'}</TableCell>
            <TableCell className="text-right num">{m.xp != null ? `+${m.xp}` : '–'}</TableCell>
            <TableCell className="hidden max-w-[16rem] truncate md:table-cell">{m.awards?.join(', ') || '–'}</TableCell>
            <TableCell className="text-right text-muted-foreground">{m.date ?? '–'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Logs({ a, p }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section>
        <h3 className="mb-2 text-sm font-medium">Log terakhir</h3>
        <pre className="max-h-[360px] overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
          {a.logs?.length ? [...a.logs].reverse().join('\n') : 'Belum ada log.'}
        </pre>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-medium">Pencapaian terbaru</h3>
        {p?.recent?.length ? (
          <ul className="flex flex-col gap-1.5 text-sm">
            {[...p.recent].reverse().map((r, i) => (
              <li key={`${r.id}-${i}`} className="flex items-baseline justify-between gap-3">
                <span>{r.name ?? r.id}</span>
                <time className="text-xs text-muted-foreground">
                  {new Date(r.ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Belum ada pencapaian yang dicap sejak runner mencatat.</p>
        )}
      </section>
    </div>
  );
}

function Detail({ a }) {
  const { profiles, issues } = useRunner();
  const p = profiles?.accounts?.find((x) => x.nick === a.nick) ?? null;
  const list = issues.get(a.nick) ?? [];
  const roles = rolesOf(a, profiles?.config);
  const shown = visibleName(a.name, a.nick);
  return (
    <Card id={`akun-${a.nick}`}>
      <CardHeader className="border-b">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Who name={a.nick} />
          {shown !== a.nick ? <span className="text-sm font-normal text-muted-foreground">nick {shown}</span> : null}
          <ModeBadge mode={a.mode} />
          <RoleBadges roles={roles} />
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusDot
            level={statusOf(a, list)[0]}
            label={list.length ? list.map((x) => x[1]).join(' · ') : statusOf(a, list)[1]}
          />
          {p?.at ? <span>profil dibaca {ago(Date.now() - p.at)}</span> : null}
        </CardDescription>
        <CardAction className="col-span-full row-start-3 flex flex-wrap gap-2 justify-self-start sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:justify-self-end">
          {a.paused ? (
            <ControlButton target={a.nick} cmd="resume" icon={PlayIcon}>
              Lanjutkan bot
            </ControlButton>
          ) : (
            <ControlButton target={a.nick} cmd="pause" icon={PauseIcon}>
              Jeda bot
            </ControlButton>
          )}
          <ControlButton target={a.nick} cmd="reload" icon={RotateCwIcon}>
            Muat ulang
          </ControlButton>
          <ControlButton
            target={a.nick}
            cmd="restart"
            variant="destructive"
            confirm={{
              title: `Restart browser ${a.nick}?`,
              body: 'Browser akun ini ditutup lalu dibuka ulang. Saat game berjalan, akun bisa dianggap AFK sebentar.',
              action: 'Restart',
            }}
          >
            Restart
          </ControlButton>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="ikhtisar">
          <TabsList variant="line" className="-ml-1">
            <TabsTrigger value="ikhtisar">Ikhtisar</TabsTrigger>
            <TabsTrigger value="misi">Misi & statistik</TabsTrigger>
            <TabsTrigger value="match">Riwayat match</TabsTrigger>
            <TabsTrigger value="log">Log</TabsTrigger>
          </TabsList>
          <TabsContent value="ikhtisar" className="pt-3">
            <Overview a={a} p={p} />
          </TabsContent>
          <TabsContent value="misi" className="pt-3">
            <Missions p={p} />
          </TabsContent>
          <TabsContent value="match" className="pt-3">
            <Matches p={p} />
          </TabsContent>
          <TabsContent value="log" className="pt-3">
            <Logs a={a} p={p} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

export default function Akun({ arg }) {
  const { accounts, issues, profiles, loaded } = useRunner();
  const selected = accounts.find((a) => a.nick === arg) ?? accounts[0];
  const byNick = new Map((profiles?.accounts ?? []).map((p) => [p.nick, p]));
  return (
    <>
      <PageHeader
        title="Akun"
        description="Pilih akun untuk melihat status bot, profil, misi Kerja Bakti, riwayat, dan kontrolnya."
      />
      <Card className="py-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Akun</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Mode</TableHead>
              <TableHead className="hidden md:table-cell">Peran</TableHead>
              <TableHead className="text-right">Level</TableHead>
              <TableHead className="hidden w-40 lg:table-cell">XP</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Pencapaian</TableHead>
              <TableHead className="hidden pr-4 text-right sm:table-cell">Sesi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!loaded || !accounts.length ? (
              <TableRow>
                <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                  {loaded ? 'Runner belum menjalankan akun.' : 'Memuat…'}
                </TableCell>
              </TableRow>
            ) : null}
            {accounts.map((a) => {
              const list = issues.get(a.nick) ?? [];
              const p = byNick.get(a.nick);
              const level = p?.level ?? a.profile?.level;
              const up = a.profile && a.levelStart != null ? a.profile.level - a.levelStart : 0;
              const active = selected?.nick === a.nick;
              return (
                <TableRow key={a.nick} data-state={active ? 'selected' : undefined} className="relative cursor-pointer">
                  <TableCell className="pl-4 font-medium">
                    <a
                      href={`#akun/${encodeURIComponent(a.nick)}`}
                      aria-current={active ? 'true' : undefined}
                      className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-sm focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    >
                      <Who name={a.nick} />
                    </a>
                  </TableCell>
                  <TableCell className="max-w-[22rem]">
                    <StatusDot
                      level={statusOf(a, list)[0]}
                      label={statusOf(a, list)[1]}
                      className="max-w-[11rem] sm:max-w-full"
                    />
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <ModeBadge mode={a.mode} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <span className="flex gap-1">
                      <RoleBadges roles={rolesOf(a, profiles?.config)} />
                    </span>
                  </TableCell>
                  <TableCell className="text-right num">
                    {level ?? '–'}
                    {up > 0 ? <span className="ml-1 text-xs text-ok">+{up}</span> : null}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {p?.xp != null && p.xpNext ? (
                      <Progress
                        value={Math.round((p.xp / p.xpNext) * 100)}
                        aria-label={`${p.xp} dari ${p.xpNext} XP`}
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">–</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-right sm:table-cell num">
                    {p ? `${p.achievementsDone}/${p.achievementsTotal}` : '–'}
                  </TableCell>
                  <TableCell className="hidden pr-4 text-right sm:table-cell num">
                    {a.games?.played ?? 0}
                    <span className="text-muted-foreground"> · {a.games?.wins ?? 0} menang</span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
      {selected ? <Detail key={selected.nick} a={selected} /> : null}
      {!selected && loaded ? (
        <Button variant="link" asChild>
          <a href="#pengaturan">Atur akun di Pengaturan</a>
        </Button>
      ) : null}
    </>
  );
}
