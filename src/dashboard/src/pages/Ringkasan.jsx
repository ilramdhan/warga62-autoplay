import { ActivityIcon, CrownIcon, Gamepad2Icon, LandmarkIcon, UsersIcon } from 'lucide-react';
import { Kpi, PageHeader, StatusDot, Swatch, Who } from '@/components/bits';
import { LineSeries, NoData } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { dec, pct, rp, shortDay } from '@/lib/api';
import { MODE_LABEL, modeSeries, modeTotals, rankNow, statusOf, winRate } from '@/lib/derive';
import { useRunner } from '@/lib/store';

// Mode digambar dengan tinta netral + pola garis (warna/hue khusus untuk akun), tetap per mode di semua grafik.
const MODE_STYLE = {
  arena: { color: 'var(--foreground)', dash: undefined },
  achieve: { color: 'var(--brand)', dash: undefined },
  grind: { color: 'var(--muted-foreground)', dash: '6 4' },
  normal: { color: 'var(--muted-foreground)', dash: '2 3' },
};
const MODE_COLOR = Object.fromEntries(Object.entries(MODE_STYLE).map(([k, v]) => [k, v.color]));

function ModeCharts() {
  const { history, accounts } = useRunner();
  if (!history) return <Skeleton className="h-[300px] rounded-xl" />;
  const { modes, rows } = modeSeries(history, accounts);
  const win = modes.map((m) => ({ key: `${m}Win`, label: MODE_LABEL[m], ...MODE_STYLE[m] }));
  const rank = modes.map((m) => ({ key: `${m}Rank`, label: MODE_LABEL[m], ...MODE_STYLE[m] }));
  const empty = rows.length < 1;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Win rate per mode</CardTitle>
          <CardDescription>Menang ÷ game berperingkat, rata-rata bergulir 7 hari</CardDescription>
        </CardHeader>
        <CardContent>
          {empty ? (
            <NoData title="Belum ada rekaman game">Grafik terisi setelah game pertama selesai.</NoData>
          ) : (
            <LineSeries
              data={rows}
              x="day"
              series={win}
              xFormat={shortDay}
              yFormat={(v) => `${v}%`}
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              ariaLabel="Win rate per mode per hari"
            />
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Rata-rata peringkat per mode</CardTitle>
          <CardDescription>Bergulir 7 hari · 1 = terbaik · Negara ikut diperingkat</CardDescription>
        </CardHeader>
        <CardContent>
          {empty ? (
            <NoData title="Belum ada rekaman game" />
          ) : (
            <LineSeries
              data={rows}
              x="day"
              series={rank}
              xFormat={shortDay}
              yFormat={(v) => (Number.isInteger(v) ? String(v) : dec(v))}
              domain={[1, 5]}
              ticks={[1, 2, 3, 4, 5]}
              reversed
              ariaLabel="Rata-rata peringkat per mode per hari"
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function LevelBoard() {
  const { accounts, profiles } = useRunner();
  const byNick = new Map((profiles?.accounts ?? []).map((p) => [p.nick, p]));
  const rows = accounts
    .map((a) => {
      const p = byNick.get(a.nick);
      return { a, level: p?.level ?? a.profile?.level ?? null, xp: p?.xp ?? null, xpNext: p?.xpNext ?? null };
    })
    .sort((x, y) => (y.level ?? -1) - (x.level ?? -1));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Level & XP</CardTitle>
        <CardDescription>Dari halaman profil tiap akun; bar = XP menuju level berikutnya</CardDescription>
      </CardHeader>
      <CardContent>
        {!rows.length ? (
          <NoData title="Runner belum menjalankan akun" />
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map(({ a, level, xp, xpNext }) => {
              const up = a.profile && a.levelStart != null ? a.profile.level - a.levelStart : 0;
              return (
                <li
                  key={a.nick}
                  className="grid grid-cols-[minmax(0,10rem)_3.5rem_1fr_auto] items-center gap-3 text-sm"
                >
                  <Who name={a.nick} />
                  <span className="num font-medium">{level != null ? `Lv ${level}` : '–'}</span>
                  {xp != null && xpNext ? (
                    <Progress
                      value={Math.round((xp / xpNext) * 100)}
                      aria-label={`${a.nick}: ${xp} dari ${xpNext} XP`}
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">XP belum terbaca</span>
                  )}
                  <span className="w-20 text-right text-xs text-muted-foreground num">
                    {xp != null && xpNext ? `${xp}/${xpNext}` : ''}
                    {up > 0 ? <span className="ml-1 text-ok">+{up}</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Trajectory() {
  const { tb, trajectory, colorOf, accountOf } = useRunner();
  if (!tb) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Kekayaan bersih game ini</CardTitle>
        </CardHeader>
        <CardContent>
          <NoData title="Belum ada game terbaca">Lintasan muncul begitu akun masuk meja.</NoData>
        </CardContent>
      </Card>
    );
  }
  const players = rankNow(tb.players);
  const series = players.map((p) => ({
    key: p.id,
    label: p.name + (accountOf(p.name) ? '' : ' (bukan akunmu)'),
    color: colorOf(p.name),
  }));
  const points = trajectory?.points ?? [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Kekayaan bersih game ini</CardTitle>
        <CardDescription>
          Per ronde sejak dashboard dibuka · ronde {tb.round}
          {tb.maxRounds ? ` dari ${tb.maxRounds}` : ''}
        </CardDescription>
        <CardAction>
          <a className="text-sm text-brand hover:underline" href="#meja">
            Buka meja
          </a>
        </CardAction>
      </CardHeader>
      <CardContent>
        {points.length < 2 ? (
          <ul className="flex flex-col gap-2">
            {players.map((p, i) => (
              <li key={p.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="w-4 text-muted-foreground num">{p.bankrupt ? '–' : i + 1}</span>
                  <Swatch color={colorOf(p.name)} />
                  <span className="truncate">{p.name}</span>
                </span>
                <span className="num">{rp(p.netWorth)}</span>
              </li>
            ))}
            <li className="pt-1 text-xs text-muted-foreground">Grafik muncul setelah dua ronde terekam.</li>
          </ul>
        ) : (
          <LineSeries
            data={points}
            x="round"
            series={series}
            xFormat={(r) => `R${r}`}
            yFormat={(v) => rp(v).replace('Rp', '')}
            height={260}
            ariaLabel="Kekayaan bersih tiap pemain per ronde"
          />
        )}
      </CardContent>
    </Card>
  );
}

function AccountStrip() {
  const { accounts, issues, tb, accountOf } = useRunner();
  const cur = tb?.players?.find((p) => p.id === tb.currentPlayer);
  const turn = cur ? accountOf(cur.name)?.nick : null;
  if (!accounts.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Status akun</CardTitle>
        <CardAction>
          <a className="text-sm text-brand hover:underline" href="#akun">
            Semua akun
          </a>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-x-8 gap-y-0.5 md:grid-cols-2">
          {accounts.map((a) => {
            const [level, what] = statusOf(a, issues.get(a.nick));
            return (
              <li key={a.nick}>
                <a
                  href={`#akun/${encodeURIComponent(a.nick)}`}
                  className="-mx-2 grid grid-cols-[minmax(0,9rem)_auto_minmax(0,1fr)] items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <Who name={a.nick} />
                  <span className="w-12">{turn === a.nick ? <Badge variant="brand">giliran</Badge> : null}</span>
                  <StatusDot level={level} label={what} className="text-xs text-muted-foreground" />
                </a>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

export default function Ringkasan() {
  const { accounts, history, profiles, loaded, tb } = useRunner();
  const online = accounts.filter((a) => a.state === 'online').length;
  const today = history?.today;
  // Semua akun main di meja yang sama: game hari ini = akun dengan game terbanyak hari ini.
  const gamesToday = history
    ? Math.max(0, ...Object.values(history.byNick ?? {}).map((h) => h.days?.[today]?.played ?? 0))
    : null;
  const totals = modeTotals(history, accounts);
  const bn = (profiles?.accounts ?? []).reduce(
    (t, p) => ({ above: t.above + (p.beatNegara?.above ?? 0), judged: t.judged + (p.beatNegara?.judged ?? 0) }),
    { above: 0, judged: 0 },
  );
  const sessionWins = accounts.reduce((n, a) => n + (a.games?.wins ?? 0), 0);
  return (
    <>
      <PageHeader
        banners
        title="Ringkasan"
        description={
          tb
            ? `Game berjalan · ronde ${tb.round}${tb.maxRounds ? `/${tb.maxRounds}` : ''} · Kas Negara ${rp(tb.treasury)}`
            : 'Tidak ada game berjalan'
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {loaded ? (
          <>
            <Kpi
              icon={UsersIcon}
              title="Akun online"
              value={`${online}/${accounts.length}`}
              hint={
                !accounts.length
                  ? 'runner belum menjalankan akun'
                  : online < accounts.length
                    ? `${accounts.length - online} belum online`
                    : 'semua browser online'
              }
            />
            <Kpi
              icon={Gamepad2Icon}
              title="Game hari ini"
              value={gamesToday}
              hint={history?.loading ? 'memuat rekaman…' : `${sessionWins} kemenangan sesi runner ini`}
            />
            <Kpi
              icon={CrownIcon}
              title="Win rate"
              value={
                totals.length
                  ? pct(
                      winRate(
                        totals.reduce((t, x) => ({ wins: t.wins + x.wins, ranked: t.ranked + x.ranked }), {
                          wins: 0,
                          ranked: 0,
                        }),
                      ),
                    )
                  : '–'
              }
              hint={
                totals.length ? (
                  <span className="flex flex-wrap gap-x-3 gap-y-1">
                    {totals.map((t) => (
                      <span key={t.mode} className="inline-flex items-center gap-1.5">
                        <Swatch color={MODE_COLOR[t.mode]} />
                        {MODE_LABEL[t.mode]} <span className="text-foreground num">{pct(winRate(t))}</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  'semua mode'
                )
              }
            />
            <Kpi
              icon={LandmarkIcon}
              title="Kalahkan Negara"
              value={bn.judged ? pct(bn.above / bn.judged) : '–'}
              hint={
                bn.judged ? `${bn.above} dari ${bn.judged} game yang bisa dinilai` : 'belum ada game yang bisa dinilai'
              }
            />
          </>
        ) : (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[104px] rounded-xl" />)
        )}
      </div>
      <AccountStrip />
      <ModeCharts />
      <div className="grid gap-4 xl:grid-cols-2">
        <Trajectory />
        <LevelBoard />
      </div>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ActivityIcon className="size-3.5" aria-hidden="true" />
        Mode di grafik = mode akun saat ini; rekaman tidak menyimpan mode lama.
      </p>
    </>
  );
}
