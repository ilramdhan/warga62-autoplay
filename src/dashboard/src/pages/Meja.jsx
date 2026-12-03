// Meja (live): papan, pemain, pinjaman, urutan giliran, biaya, setelan room, insight akun pintar, kejadian,
// klasemen akhir, dan ruang tunggu (lobby).
import { Fragment, useState } from 'react';
import { DicesIcon, LandmarkIcon, TriangleAlertIcon, UsersIcon } from 'lucide-react';
import { TILES, PROVINCES } from '@core/data/board.js';
import { PageHeader, StatusDot, Swatch } from '@/components/bits';
import { NoData } from '@/components/charts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ago, pct, rp } from '@/lib/api';
import { rankNow, winChances } from '@/lib/derive';
import { useRunner } from '@/lib/store';

const MODE = { survival: 'Survival', ronde: 'Ronde' };
const DIFF = { easy: 'Santai', medium: 'Normal', hard: 'Inflasi', extreme: 'Krismon' };
const KIND = {
  start: 'Start',
  takdir: 'Takdir',
  musibah: 'Musibah',
  tax: 'Pajak',
  jail: 'Lapas',
  toll: 'Tol',
  parking: 'Parkir',
  raid: 'Razia',
  court: 'Sidang',
};
const PROVINCE_IDS = Object.keys(PROVINCES);
// Provinsi = urutan di papan, ditandai dengan nomor (bukan warna) supaya warna tetap milik pemain.
const provNo = (prov) => PROVINCE_IDS.indexOf(prov) + 1;

/** Papan 13×13 (48 petak di tepi). Bingkai = warna pemilik, titik = token, garis kecil = level bangunan. */
function Board({ tb }) {
  const { colorOf } = useRunner();
  const byId = new Map(tb.players.map((p) => [p.id, p]));
  const own = new Map((tb.tiles ?? []).map((x) => [x[0], x]));
  const cur = byId.get(tb.currentPlayer);
  return (
    <div
      className="grid aspect-square w-full gap-[2px] text-[11px] leading-tight"
      style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))', gridTemplateRows: 'repeat(13, minmax(0, 1fr))' }}
      role="img"
      aria-label={`Papan: ${own.size} petak dimiliki${cur ? `, giliran ${cur.name}` : ''}. Rincian ada di tabel pemain.`}
    >
      {TILES.map((t, i) => {
        const side = Math.floor(i / 12);
        const off = i % 12;
        const [r, c] = [
          [13, 13 - off],
          [13 - off, 1],
          [1, 1 + off],
          [1 + off, 13],
        ][side];
        const o = own.get(i);
        const owner = o ? byId.get(o[1]) : null;
        const oc = o ? (o[1] === 'state' ? 'var(--muted-foreground)' : colorOf(owner?.name ?? o[1])) : null;
        const here = tb.players.filter((p) => !p.bankrupt && p.position === i);
        const label = t.province ? t.name : (KIND[t.kind] ?? t.name);
        const tip = `${i}. ${t.name}${t.province ? ` · ${PROVINCES[t.province].name}` : ''}${
          o ? ` · ${owner?.name ?? o[1]} · level ${o[2]}${o[3] ? ' · digadai' : ''}` : ''
        }${here.length ? ` · di sini: ${here.map((p) => p.name).join(', ')}` : ''}`;
        return (
          <Tooltip key={i}>
            <TooltipTrigger asChild>
              <div
                className={`relative flex min-w-0 flex-col justify-between overflow-hidden rounded-[3px] p-[3px] ${
                  t.province ? 'bg-card' : 'bg-muted text-muted-foreground'
                } ${o?.[3] ? 'opacity-55' : ''}`}
                style={{
                  gridRow: r,
                  gridColumn: c,
                  boxShadow: oc ? `inset 0 0 0 2px ${oc}` : 'inset 0 0 0 1px var(--border)',
                }}
              >
                <span className="truncate">{label}</span>
                <span className="flex items-end justify-between gap-0.5">
                  {t.province ? <span className="text-muted-foreground num">P{provNo(t.province)}</span> : <span />}
                  {o?.[2] ? (
                    <span className="flex gap-px" aria-hidden="true">
                      {Array.from({ length: o[2] }, (_, k) => (
                        <i key={k} className="block h-1.5 w-[3px] rounded-[1px]" style={{ background: oc }} />
                      ))}
                    </span>
                  ) : null}
                </span>
                {here.length ? (
                  <span className="absolute top-[3px] right-[3px] flex -space-x-1" aria-hidden="true">
                    {here.map((p) => (
                      <i
                        key={p.id}
                        className={`block size-2.5 rounded-full ring-2 ${p.id === tb.currentPlayer ? 'ring-foreground' : 'ring-card'}`}
                        style={{ background: colorOf(p.name) }}
                      />
                    ))}
                  </span>
                ) : null}
              </div>
            </TooltipTrigger>
            <TooltipContent>{tip}</TooltipContent>
          </Tooltip>
        );
      })}
      <div
        className="flex flex-col items-center justify-center gap-1.5 p-3 text-center text-xs sm:text-sm"
        style={{ gridRow: '2 / 13', gridColumn: '2 / 13' }}
      >
        <span className="text-muted-foreground">
          Ronde {tb.round}
          {tb.maxRounds ? ` dari ${tb.maxRounds}` : ''}
        </span>
        {cur ? (
          <span className="flex items-center gap-2 text-base font-semibold sm:text-lg">
            <Swatch color={colorOf(cur.name)} className="size-2.5" />
            {cur.name}
          </span>
        ) : null}
        {tb.dice ? (
          <span className="flex items-center gap-1.5">
            <DicesIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            {tb.dice.join(' + ')}
          </span>
        ) : null}
        {tb.pending?.kind ? (
          <span className="text-muted-foreground">
            Menunggu: {tb.pending.kind}
            {tb.pending.tile != null ? ` ${TILES[tb.pending.tile]?.name ?? tb.pending.tile}` : ''}
            {tb.pending.price != null ? ` (${rp(tb.pending.price)})` : ''}
          </span>
        ) : null}
        {tb.pending?.card ? <span>Kartu: {tb.pending.card}</span> : null}
        <span className="text-muted-foreground">
          Sewa ×{tb.rentMultiplier} · biaya ×{tb.feeMultiplier}
        </span>
      </div>
    </div>
  );
}

function Players({ tb }) {
  const { colorOf, accountOf } = useRunner();
  const sorted = rankNow(tb.players);
  const top = sorted[0]?.netWorth ?? 0;
  const provName = (k) => PROVINCES[k]?.name ?? k;
  const chances = winChances(tb);
  const chanceOf = (id) => chances.find((c) => c.id === id)?.chance;
  const negara = chanceOf('state');
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-8 pl-4">#</TableHead>
          <TableHead>Pemain</TableHead>
          <TableHead className="text-right">Kekayaan</TableHead>
          <TableHead className="text-right" title="Perkiraan dari kekayaan bersih & sisa ronde, bukan prediksi pasti">
            Peluang juara
          </TableHead>
          <TableHead className="text-right">Kas</TableHead>
          <TableHead className="hidden text-right md:table-cell">Aset</TableHead>
          <TableHead className="hidden text-right lg:table-cell">Utang</TableHead>
          <TableHead className="hidden text-right lg:table-cell">Piutang</TableHead>
          <TableHead className="hidden xl:table-cell">Provinsi</TableHead>
          <TableHead className="hidden xl:table-cell">Posisi</TableHead>
          <TableHead className="hidden pr-4 2xl:table-cell">Kartu simpanan</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((p, i) => {
          const acc = accountOf(p.name);
          const tags = [];
          if (p.id === tb.currentPlayer) tags.push(['brand', 'giliran']);
          if (p.bankrupt) tags.push(['destructive', 'bangkrut']);
          if (p.inJail) tags.push(['warn', 'Lapas']);
          if (p.skipTurns) tags.push(['warn', `lewati ${p.skipTurns}`]);
          if (p.afk) tags.push(['destructive', 'AFK']);
          if (p.auto) tags.push(['warn', 'Auto']);
          if (p.connected === false) tags.push(['destructive', 'putus']);
          if (acc?.paused) tags.push(['warn', 'bot dijeda']);
          if (!acc) tags.push(['outline', 'bukan akunmu']);
          const gap = i && !p.bankrupt ? (p.netWorth ?? 0) - top : null;
          return (
            <TableRow key={p.id} className={p.bankrupt ? 'text-muted-foreground' : ''}>
              <TableCell className="pl-4 text-muted-foreground num">{p.bankrupt ? '–' : i + 1}</TableCell>
              <TableCell>
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="flex items-center gap-2 font-medium">
                    <Swatch color={colorOf(p.name)} />
                    <span className="truncate">{p.name}</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      {[acc && acc.nick !== p.name ? acc.nick : null, p.id].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {tags.length ? (
                    <span className="flex flex-wrap gap-1">
                      {tags.map(([v, t]) => (
                        <Badge key={t} variant={v}>
                          {t}
                        </Badge>
                      ))}
                    </span>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="text-right">
                <div className="font-medium num">{rp(p.netWorth)}</div>
                {gap != null && gap < 0 ? (
                  <div className="text-xs text-muted-foreground num" title="Selisih ke pemimpin">
                    {rp(gap)} dari #1
                  </div>
                ) : null}
              </TableCell>
              <TableCell className="text-right num">
                <ChanceCell value={p.bankrupt ? 0 : chanceOf(p.id)} />
              </TableCell>
              <TableCell className="text-right num">{rp(p.cash)}</TableCell>
              <TableCell className="hidden text-right md:table-cell">
                <div className="num">{rp(p.assetValue)}</div>
                <div className="text-xs text-muted-foreground num">{p.tiles} kota</div>
              </TableCell>
              <TableCell className="hidden text-right lg:table-cell num">{p.debt ? rp(p.debt) : '–'}</TableCell>
              <TableCell className="hidden text-right lg:table-cell num">
                {p.receivables ? rp(p.receivables) : '–'}
              </TableCell>
              <TableCell className="hidden max-w-[12rem] xl:table-cell">
                <span className="line-clamp-2">{p.provinces?.length ? p.provinces.map(provName).join(', ') : '–'}</span>
              </TableCell>
              <TableCell className="hidden xl:table-cell">
                <span className="text-muted-foreground num">{p.position}</span> {TILES[p.position]?.name ?? ''}
              </TableCell>
              <TableCell className="hidden pr-4 2xl:table-cell">{p.keepCards?.join(', ') || '–'}</TableCell>
            </TableRow>
          );
        })}
        {negara != null ? (
          <TableRow className="text-muted-foreground">
            <TableCell className="pl-4">–</TableCell>
            <TableCell>Negara (Kas Negara)</TableCell>
            <TableCell className="text-right num">{rp(tb.treasury)}</TableCell>
            <TableCell className="text-right num">
              <ChanceCell value={negara} />
            </TableCell>
            <TableCell colSpan={7} />
          </TableRow>
        ) : null}
      </TableBody>
    </Table>
  );
}

/** Peluang juara + peluang kalah (100% − peluang) dalam satu sel. */
function ChanceCell({ value }) {
  if (value == null) return '–';
  return (
    <>
      <div className="font-medium">{pct(value)}</div>
      <div className="text-xs text-muted-foreground">kalah {pct(1 - value)}</div>
    </>
  );
}

function Loans({ tb }) {
  const name = (id) => tb.players.find((p) => p.id === id)?.name ?? (id === 'state' ? 'Negara' : id);
  if (!tb.loans?.length) return <p className="text-sm text-muted-foreground">Tidak ada pinjaman aktif.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Peminjam</TableHead>
          <TableHead>Pemberi</TableHead>
          <TableHead className="text-right">Sisa</TableHead>
          <TableHead className="text-right">Giliran</TableHead>
          <TableHead>Jenis</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tb.loans.map((l, i) => (
          <TableRow key={i}>
            <TableCell>{name(l.borrower)}</TableCell>
            <TableCell>{name(l.lender)}</TableCell>
            <TableCell className="text-right num">{rp(l.owed)}</TableCell>
            <TableCell className="text-right num">{l.turnsLeft ?? '–'}</TableCell>
            <TableCell>{l.kind ?? '–'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Dl({ rows }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => (
          <Fragment key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right num">{v}</dd>
          </Fragment>
        ))}
    </dl>
  );
}

function RulesCard({ tb }) {
  const f = tb.fees ?? {};
  const room = tb.room ?? {};
  const order = (tb.turnOrder ?? []).map((id) => tb.players.find((p) => p.id === id)).filter(Boolean);
  const { colorOf } = useRunner();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Aturan & biaya</CardTitle>
        <CardDescription>
          {MODE[tb.gameMode] ?? tb.gameMode ?? '–'} · {DIFF[tb.difficulty] ?? tb.difficulty ?? '–'}
          {tb.tempo ? ` · tempo ${tb.tempo}` : ''}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {order.length ? (
          <div>
            <h3 className="mb-1.5 text-xs text-muted-foreground">Urutan giliran</h3>
            <ol className="flex flex-wrap gap-1.5 text-sm">
              {order.map((p, i) => (
                <li
                  key={p.id}
                  className={`flex items-center gap-1.5 rounded-md border px-2 py-0.5 ${
                    p.id === tb.currentPlayer ? 'border-foreground' : ''
                  } ${p.bankrupt ? 'text-muted-foreground line-through' : ''}`}
                >
                  <span className="text-xs text-muted-foreground num">{i + 1}</span>
                  <Swatch color={colorOf(p.name)} />
                  {p.name}
                </li>
              ))}
            </ol>
          </div>
        ) : null}
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Dl
            rows={[
              ['Kas Negara', rp(tb.treasury)],
              ['Gaji giliran ini', tb.salaryThisTurn != null ? rp(tb.salaryThisTurn) : null],
              ['Tol', f.toll != null ? rp(f.toll) : null],
              ['Parkir', f.parking != null ? rp(f.parking) : null],
              ['Denda razia', f.raidFine != null ? rp(f.raidFine) : null],
              ['Denda sidang', f.courtFine != null ? rp(f.courtFine) : null],
              ['Menang sidang', f.courtWin != null ? rp(f.courtWin) : null],
              ['Jaminan Lapas', f.bail != null ? rp(f.bail) : null],
              ['Krisis', tb.crisis ? 'aktif' : 'tidak'],
            ]}
          />
          <div>
            <h3 className="mb-1.5 text-xs text-muted-foreground">Setelan room</h3>
            <Dl
              rows={[
                ['Peta', room.map],
                ['Akses', room.visibility],
                ['Modal awal', room.startingCash != null ? rp(room.startingCash) : null],
                ['Maks. pemain', room.maxPlayers],
                ['Malam penghargaan', room.awards == null ? null : room.awards ? 'ya' : 'tidak'],
              ]}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

/** Insight dari akun bot (dari status.insight). Pilih akun yang dilihat. */
function InsightCard() {
  const { accounts } = useRunner();
  const withInsight = accounts.filter((a) => a.status?.insight);
  const [pick, setPick] = useState('');
  const a = withInsight.find((x) => x.nick === pick) ?? withInsight.find((x) => x.mode === 'arena') ?? withInsight[0];
  const ins = a?.status?.insight;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Insight bot</CardTitle>
        <CardDescription>Bacaan strategi dari sudut pandang satu akun</CardDescription>
        {withInsight.length > 1 ? (
          <CardAction>
            <Select value={a?.nick} onValueChange={setPick}>
              <SelectTrigger size="sm" aria-label="Akun insight">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {withInsight.map((x) => (
                    <SelectItem key={x.nick} value={x.nick}>
                      {x.nick}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!ins ? (
          <p className="text-sm text-muted-foreground">Belum ada insight; terisi saat bot di meja.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge
                variant={ins.me.stance === 'bertahan' ? 'warn' : ins.me.stance === 'agresif' ? 'brand' : 'secondary'}
              >
                {ins.me.stance}
              </Badge>
              {ins.me.vsNegara ? (
                <Badge variant="outline">
                  <LandmarkIcon data-icon="inline-start" aria-hidden="true" />
                  {ins.me.vsNegara}
                </Badge>
              ) : null}
              {ins.leaderName ? <span className="text-muted-foreground">pemimpin: {ins.leaderName}</span> : null}
            </div>
            <p className="text-sm text-muted-foreground">{ins.me.stanceWhy}</p>
            <Dl
              rows={[
                ['Kekayaan', rp(ins.me.netWorth)],
                ['Cadangan', rp(ins.me.reserve)],
                ['Risiko sewa 2 giliran', rp(ins.me.exposure)],
              ]}
            />
            {ins.strategy?.length || ins.notes?.length ? (
              <ul className="flex list-disc flex-col gap-1 pl-4 text-sm marker:text-muted-foreground">
                {[...(ins.strategy ?? []), ...(ins.notes ?? [])].map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            ) : null}
            {ins.opponents?.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lawan</TableHead>
                    <TableHead>Gaya</TableHead>
                    <TableHead className="text-right">Ancaman</TableHead>
                    <TableHead className="hidden sm:table-cell">Perubahan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ins.opponents.map((o) => (
                    <TableRow key={o.name}>
                      <TableCell>
                        {o.name}
                        {o.own ? null : <span className="text-xs text-muted-foreground"> · lawan luar</span>}
                      </TableCell>
                      <TableCell>
                        {o.style}
                        <span className="text-muted-foreground"> · {o.trend}</span>
                      </TableCell>
                      <TableCell className="text-right num">{o.threat ? rp(o.threat) : '–'}</TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">
                        {o.changes?.join(', ') || '–'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Lobby({ lobby, foreign }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UsersIcon className="size-4" aria-hidden="true" />
          Ruang tunggu
        </CardTitle>
        <CardDescription>
          {lobby.connected} terhubung · {lobby.afk} AFK{lobby.host ? ` · host ${lobby.host}` : ''}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {foreign?.length ? (
          <Alert variant="bad">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertTitle>Pemain di luar daftar akun: {foreign.join(', ')}</AlertTitle>
            <AlertDescription>Bot tidak memulai game. Kick manual dari game bila bukan akunmu.</AlertDescription>
          </Alert>
        ) : null}
        <ul className="flex flex-col divide-y text-sm">
          {lobby.players.map((p) => (
            <li key={p.name} className="flex items-center justify-between gap-3 py-2">
              <span className="flex items-center gap-2">
                {p.name}
                {p.host ? <Badge variant="secondary">host</Badge> : null}
              </span>
              <StatusDot
                level={p.connected === false ? 'bad' : p.afk ? 'warn' : 'ok'}
                label={p.connected === false ? 'putus' : p.afk ? 'AFK' : 'terhubung'}
              />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function Standings({ tb }) {
  const { colorOf } = useRunner();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Klasemen akhir</CardTitle>
        <CardDescription>Peringkat dari layar hasil; Negara ikut diperingkat</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col divide-y text-sm">
          {tb.standings.map((s) => (
            <li key={`${s.rank}-${s.id}`} className="flex items-center justify-between gap-3 py-2">
              <span className="flex items-center gap-3">
                <span className="w-5 text-muted-foreground num">{s.rank}</span>
                <Swatch color={colorOf(s.name)} />
                <span className={s.bankrupt ? 'text-muted-foreground line-through' : 'font-medium'}>{s.name}</span>
              </span>
              <span className="num">{s.netWorth != null ? rp(s.netWorth) : '–'}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function Events({ tb }) {
  if (!tb.events?.length) {
    return <p className="text-sm text-muted-foreground">Belum ada kejadian sejak bot memantau meja ini.</p>;
  }
  return (
    <ol className="flex max-h-[320px] flex-col gap-1.5 overflow-auto text-sm">
      {[...tb.events].reverse().map((e, i) => (
        <li key={i} className={i ? 'text-muted-foreground' : ''}>
          {e}
        </li>
      ))}
    </ol>
  );
}

export default function Meja() {
  const { tb, st, tableTs, accounts } = useRunner();
  const room = accounts.map((a) => a.path).find((p) => p?.startsWith('/room'));
  if (!tb) {
    return (
      <>
        <PageHeader title="Meja" description="Snapshot meja dari bot, diperbarui tiap ±2 detik." />
        <NoData title="Belum ada game terbaca">
          Meja tampil begitu salah satu akun masuk room dan bot mengirim snapshot.
        </NoData>
      </>
    );
  }
  const over = tb.phase === 'game_over';
  return (
    <>
      <PageHeader
        title="Meja"
        description={
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            <span>Fase {tb.phase ?? '–'}</span>
            {room ? <span>room {room.split('/').pop()}</span> : null}
            {tb.maxRounds && tb.roundsLeft != null ? <span>sisa {tb.roundsLeft} ronde</span> : null}
            {tableTs ? <span>diperbarui {ago(st.now - tableTs)}</span> : null}
          </span>
        }
        actions={tb.crisis ? <Badge variant="destructive">Krisis: sewa ×{tb.rentMultiplier}</Badge> : null}
      />
      {tb.foreign?.length && !tb.lobby ? (
        <Alert variant="bad">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>Ada pemain di luar daftar akun: {tb.foreign.join(', ')}</AlertTitle>
          <AlertDescription>Pengaman menahan bot memulai game di room yang berisi pemain asing.</AlertDescription>
        </Alert>
      ) : null}
      {over && tb.standings?.length ? <Standings tb={tb} /> : null}
      {tb.lobby ? <Lobby lobby={tb.lobby} foreign={tb.foreign} /> : null}
      <Card className="pb-0">
        <CardHeader>
          <CardTitle>Pemain</CardTitle>
          <CardDescription>Urut kekayaan bersih (kas + aset − utang)</CardDescription>
        </CardHeader>
        <Players tb={tb} />
      </Card>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,600px)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Papan</CardTitle>
            <CardDescription>
              Bingkai = pemilik · P1–P12 = provinsi · pudar = digadai · arahkan kursor untuk detail
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <div className="min-w-[560px]">
              <Board tb={tb} />
            </div>
          </CardContent>
        </Card>
        <InsightCard />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <RulesCard tb={tb} />
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Pinjaman</CardTitle>
            </CardHeader>
            <CardContent>
              <Loans tb={tb} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Kejadian game</CardTitle>
              <CardDescription>Terbaru di atas</CardDescription>
            </CardHeader>
            <CardContent>
              <Events tb={tb} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
