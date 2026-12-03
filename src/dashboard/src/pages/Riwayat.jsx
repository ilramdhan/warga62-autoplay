// Riwayat lintas sesi (/api/history), heatmap menang per hari, CSV, dan penampil log semua akun.
import { DownloadIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader, Who } from '@/components/bits';
import { NoData } from '@/components/charts';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { dec, duration, hhmm, pct, shortDay } from '@/lib/api';
import { avgRank, etaNext, historyCsv, visibleName, winRate } from '@/lib/derive';
import { useRunner } from '@/lib/store';

function Totals() {
  const { history: h, accounts, st } = useRunner();
  if (!h) return <Skeleton className="h-[320px] rounded-xl" />;
  const today = h.today;
  const total = Object.values(h.byNick).reduce((n, x) => n + x.played, 0);
  const download = () => {
    const url = URL.createObjectURL(new Blob([historyCsv(h, accounts)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `warga62-riwayat-${today}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('CSV diunduh', { description: 'Per akun per hari.' });
  };
  return (
    <Card className="pb-0">
      <CardHeader>
        <CardTitle>Per akun</CardTitle>
        <CardDescription>
          {h.loading
            ? 'Memuat rekaman sesi…'
            : h.since
              ? `${total} hasil game sejak ${new Date(h.since).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}`
              : 'Belum ada rekaman game.'}
        </CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={download} disabled={!total}>
            <DownloadIcon data-icon="inline-start" aria-hidden="true" />
            Unduh CSV
          </Button>
        </CardAction>
      </CardHeader>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Akun</TableHead>
            <TableHead className="text-right">Hari ini</TableHead>
            <TableHead className="text-right">Menang hari ini</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Total</TableHead>
            <TableHead className="text-right">Win rate</TableHead>
            <TableHead className="hidden text-right md:table-cell">Rata² peringkat</TableHead>
            <TableHead className="hidden text-right lg:table-cell">Game/jam</TableHead>
            <TableHead className="hidden pr-4 text-right lg:table-cell">Laju level</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {accounts.map((a) => {
            const x = h.byNick[a.nick] ?? { played: 0, wins: 0, ranked: 0, rankSum: 0, days: {} };
            const d = x.days?.[today] ?? { played: 0, wins: 0, ranked: 0 };
            const eta = etaNext(x, st?.now ?? Date.now());
            return (
              <TableRow key={a.nick}>
                <TableCell className="pl-4">
                  <Who name={a.nick} />
                </TableCell>
                <TableCell className="text-right num">{d.played}</TableCell>
                <TableCell className="text-right num">{d.ranked ? `${d.wins} (${pct(winRate(d))})` : '–'}</TableCell>
                <TableCell className="hidden text-right text-muted-foreground sm:table-cell num">{x.played}</TableCell>
                <TableCell
                  className="text-right num"
                  title={x.ranked < x.played ? `dari ${x.ranked} game yang peringkatnya tercatat` : undefined}
                >
                  {pct(winRate(x))}
                </TableCell>
                <TableCell className="hidden text-right md:table-cell num">{dec(avgRank(x))}</TableCell>
                <TableCell
                  className="hidden text-right lg:table-cell num"
                  title={x.cycleMs ? `median ${duration(x.cycleMs)} per game` : undefined}
                >
                  {x.cycleMs ? dec(3600e3 / x.cycleMs) : '–'}
                </TableCell>
                <TableCell
                  className="hidden pr-4 text-right lg:table-cell num"
                  title={
                    x.msPerLevel ? `rata² ${duration(x.msPerLevel)} per level` : 'butuh ≥1 kenaikan level teramati'
                  }
                >
                  {x.msPerLevel ? `${duration(x.msPerLevel)}/level` : '–'}
                  {eta != null && x.msPerLevel ? (
                    <span className="block text-xs text-muted-foreground">
                      {eta === 0 ? 'segera' : `sisa ± ${duration(eta)}`}
                    </span>
                  ) : null}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

/** Heatmap menang per hari: satu warna (biru), terang→gelap = win rate. Angka selalu tertulis di sel. */
function Days() {
  const { history: h, accounts } = useRunner();
  if (!h) return null;
  const days = [...new Set(Object.values(h.byNick).flatMap((x) => Object.keys(x.days ?? {})))].sort().slice(-10);
  if (!days.length) return null;
  const shade = (w) => `color-mix(in oklch, var(--chart-1) ${Math.round(10 + w * 45)}%, var(--card))`;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Menang per hari</CardTitle>
        <CardDescription>Menang/berperingkat · makin pekat = win rate makin tinggi</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th scope="col" className="text-left font-normal text-muted-foreground">
                <span className="sr-only">Akun</span>
              </th>
              {days.map((d) => (
                <th key={d} scope="col" className="font-normal whitespace-nowrap text-muted-foreground">
                  {shortDay(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.nick}>
                <th scope="row" className="pr-2 text-left font-normal">
                  <Who name={a.nick} className="max-w-[9rem]" />
                </th>
                {days.map((k) => {
                  const d = h.byNick[a.nick]?.days?.[k];
                  const w = d?.ranked ? d.wins / d.ranked : 0;
                  return (
                    <td key={k} className="p-0">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            tabIndex={0}
                            aria-label={`${a.nick}, ${shortDay(k)}: ${!d?.played ? 'tidak main' : d.ranked ? `menang ${d.wins} dari ${d.ranked}` : `${d.played} game`}`}
                            className="flex h-8 min-w-12 items-center justify-center rounded-md num"
                            style={{
                              background: d?.ranked ? shade(w) : 'var(--muted)',
                            }}
                          >
                            {!d?.played ? (
                              <span className="text-muted-foreground">·</span>
                            ) : d.ranked ? (
                              `${d.wins}/${d.ranked}`
                            ) : (
                              d.played
                            )}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          {!d?.played
                            ? `${a.nick} ${k}: tidak main`
                            : d.ranked
                              ? `${a.nick} ${k}: menang ${d.wins} dari ${d.ranked}, rata² peringkat ${dec(avgRank(d))}`
                              : `${a.nick} ${k}: ${d.played} game, peringkat tidak tercatat`}
                        </TooltipContent>
                      </Tooltip>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

const KIND_TONE = { error: 'text-bad', warn: 'text-warn' };

function LogViewer() {
  const { st, tb, accounts, colorOf } = useRunner();
  const [nick, setNick] = useState('all');
  const [level, setLevel] = useState('all');
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = [];
    if (nick === 'all' && level === 'all') {
      for (const e of [...(tb?.events ?? [])].reverse()) {
        out.push({ key: `g-${e}`, ts: null, nick: 'meja', kind: 'game', msg: e });
      }
    }
    for (const [i, f] of [...(st?.feed ?? [])].reverse().entries()) {
      if (nick !== 'all' && f.nick !== nick) continue;
      if (level === 'problems' && f.kind !== 'warn' && f.kind !== 'error') continue;
      out.push({
        key: `${f.ts}-${i}`,
        ts: f.ts,
        nick: f.nick,
        kind: f.kind,
        msg: String(f.msg).replace(/^\d\d[.:]\d\d[.:]\d\d (info|warn|error) /, ''),
      });
    }
    return needle ? out.filter((r) => r.msg.toLowerCase().includes(needle)) : out;
  }, [st?.feed, tb?.events, nick, level, q]);
  return (
    <Card className="pb-0">
      <CardHeader className="gap-3">
        <CardTitle>Log & kejadian</CardTitle>
        <CardDescription>80 baris terakhir semua akun, terbaru di atas</CardDescription>
        <div className="flex flex-wrap items-center gap-3">
          <Select value={nick} onValueChange={setNick}>
            <SelectTrigger aria-label="Saring akun" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua akun</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.nick} value={a.nick}>
                    {a.name ? `${visibleName(a.name, a.nick)} (${a.nick})` : a.nick}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <ToggleGroup
            type="single"
            variant="outline"
            value={level}
            onValueChange={(v) => v && setLevel(v)}
            aria-label="Tingkat log"
          >
            <ToggleGroupItem value="all">Semua</ToggleGroupItem>
            <ToggleGroupItem value="problems">Peringatan & error</ToggleGroupItem>
          </ToggleGroup>
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari teks…"
            aria-label="Cari di log"
            className="w-full sm:w-56"
          />
        </div>
      </CardHeader>
      {!rows.length ? (
        <CardContent className="pb-6">
          <NoData title={level === 'problems' ? 'Tidak ada peringatan atau error' : 'Belum ada kejadian'} />
        </CardContent>
      ) : (
        <ol className="max-h-[560px] overflow-auto border-t font-mono text-xs" aria-live="off">
          {rows.map((r) => (
            <li
              key={r.key}
              className="grid grid-cols-[3.5rem_8rem_1fr] gap-3 border-b px-4 py-1.5 last:border-b-0 sm:grid-cols-[3.5rem_10rem_1fr]"
            >
              <time className="text-muted-foreground" dateTime={r.ts ? new Date(r.ts).toISOString() : undefined}>
                {r.ts ? hhmm(r.ts) : 'game'}
              </time>
              <span className="flex min-w-0 items-center gap-1.5 font-sans">
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: r.nick === 'meja' ? 'var(--muted-foreground)' : colorOf(r.nick) }}
                />
                <span className="truncate">{r.nick}</span>
              </span>
              <span className={`min-w-0 break-words ${KIND_TONE[r.kind] ?? ''}`}>
                {r.kind === 'error' || r.kind === 'warn' ? (
                  <span className="mr-1.5 font-medium uppercase">{r.kind}</span>
                ) : null}
                {r.msg}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export default function Riwayat() {
  return (
    <>
      <PageHeader
        title="Riwayat & log"
        description="Statistik dari semua rekaman .runner-logs plus log langsung semua akun."
      />
      <Totals />
      <Days />
      <LogViewer />
    </>
  );
}
