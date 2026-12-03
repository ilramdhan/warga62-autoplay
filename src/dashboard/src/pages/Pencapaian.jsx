// Pencapaian: rencana game berikutnya + setelan target (POST /api/achieve) + matriks akun × pencapaian.
import { CheckIcon, ChevronRightIcon, SearchIcon, TargetIcon } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader, Swatch } from '@/components/bits';
import { NoData } from '@/components/charts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { pct, post } from '@/lib/api';
import { useRunner } from '@/lib/store';

const CATEGORY = {
  'warga-baru': 'Warga baru',
  tanah: 'Tanah',
  utang: 'Utang',
  hukum: 'Hukum',
  'kartu-dadu': 'Kartu & dadu',
  piala: 'Piala',
  teman: 'Teman',
  langganan: 'Langganan',
  'segala-cuaca': 'Segala cuaca',
  spesial: 'Spesial',
  rahasia: 'Rahasia',
};
const AUTOMATABLE = {
  both: 'otomatis (semua mode)',
  grind: 'otomatis (grinding)',
  arena: 'otomatis (arena)',
  achieve: 'otomatis (pencapaian)',
  manual: 'manual',
};
const NONE = '__none__';

function TargetSettings({ profiles, accounts }) {
  const { reloadProfiles } = useRunner();
  const cfg = profiles?.config ?? {};
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  // Isian mengikuti server sampai pengguna mengubahnya. Setelah Simpan, isian baru dilepas saat server sudah
  // mengirim nilai yang sama (bukan langsung), supaya pilihan tidak sempat kembali ke nilai lama.
  useEffect(() => {
    if (busy || !form) return;
    const same =
      (cfg.achieveTarget ?? '') === form.achieveTarget &&
      (cfg.beatNegaraAccount ?? '') === form.beatNegaraAccount &&
      (cfg.beatNegaraChance ?? 0) === form.beatNegaraChance;
    if (same) setForm(null);
  }, [cfg.achieveTarget, cfg.beatNegaraAccount, cfg.beatNegaraChance, busy, form]);
  const v = form ?? {
    achieveTarget: cfg.achieveTarget ?? '',
    beatNegaraAccount: cfg.beatNegaraAccount ?? '',
    beatNegaraChance: cfg.beatNegaraChance ?? 0,
  };
  const dirty = form != null;
  const set = (k, val) => setForm({ ...v, [k]: val });
  const save = async () => {
    setBusy(true);
    const r = await post('/api/achieve', v);
    setBusy(false);
    if (r.ok) {
      toast.success('Tersimpan', { description: 'Berlaku mulai game berikutnya, tanpa restart.' });
      reloadProfiles();
    } else {
      toast.error('Tidak disimpan', { description: (r.data?.errors ?? [String(r.data)]).join(' ') });
    }
  };
  const labels = profiles?.accounts?.map((a) => a.nick) ?? accounts.map((a) => a.nick);
  const bn = profiles?.accounts?.find((a) => a.nick === v.beatNegaraAccount)?.beatNegara;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Target</CardTitle>
        <CardDescription>Berlaku mulai game berikutnya, tanpa restart akun.</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="achieve-target">Akun utama (Kejar Pencapaian)</FieldLabel>
            <Select value={v.achieveTarget || NONE} onValueChange={(x) => set('achieveTarget', x === NONE ? '' : x)}>
              <SelectTrigger id="achieve-target" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={NONE}>Tidak ada</SelectItem>
                  {labels.map((n) => (
                    <SelectItem key={n} value={n}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>Akun lain bermode Pencapaian menjadi pendukung.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="beat-account">Kejar kalahkan Negara</FieldLabel>
            <Select
              value={v.beatNegaraAccount || NONE}
              onValueChange={(x) => set('beatNegaraAccount', x === NONE ? '' : x)}
            >
              <SelectTrigger id="beat-account" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={NONE}>Mati</SelectItem>
                  {labels.map((n) => {
                    const mode = accounts.find((a) => a.nick === n)?.mode;
                    const off = Boolean(mode) && mode !== 'arena';
                    return (
                      <SelectItem key={n} value={n} disabled={off}>
                        {n}
                        {off ? ' (bukan Arena)' : ''}
                      </SelectItem>
                    );
                  })}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>
              Hanya akun bermode Arena. Ganti mode akun ini ke non-Arena di Pengaturan = fitur ini dimatikan otomatis.
            </FieldDescription>
          </Field>
          <Field data-disabled={!v.beatNegaraAccount || undefined}>
            <div className="flex items-baseline justify-between">
              <FieldLabel id="beat-chance-label">Peluang per game</FieldLabel>
              <span className="text-sm font-medium num">{pct(v.beatNegaraChance)}</span>
            </div>
            <Slider
              thumbLabel="Peluang kejar kalahkan Negara per game"
              min={0}
              max={1}
              step={0.05}
              value={[v.beatNegaraChance]}
              disabled={!v.beatNegaraAccount}
              onValueChange={([x]) => set('beatNegaraChance', Math.round(x * 100) / 100)}
            />
            {bn ? (
              <FieldDescription>
                Di atas Negara {bn.above}/{bn.judged} game ({pct(bn.judged ? bn.above / bn.judged : null)}); saat aktif{' '}
                {bn.active.above}/{bn.active.judged}.
              </FieldDescription>
            ) : null}
          </Field>
        </FieldGroup>
      </CardContent>
      <CardFooter className="gap-2">
        <Button onClick={save} disabled={!dirty || busy}>
          {busy ? 'Menyimpan…' : 'Simpan target'}
        </Button>
        {dirty ? (
          <Button variant="ghost" onClick={() => setForm(null)}>
            Batal
          </Button>
        ) : null}
      </CardFooter>
    </Card>
  );
}

function PlanCard({ data, byId }) {
  const plan = data?.plan;
  const room = plan?.room ?? {};
  const roomText = [
    room.map,
    room.mode,
    room.rounds && `${room.rounds} ronde`,
    room.difficulty,
    room.startingCash && `modal ${room.startingCash} jt`,
    room.awards != null && (room.awards ? 'penghargaan' : null),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TargetIcon className="size-4" aria-hidden="true" />
          Rencana game berikutnya
        </CardTitle>
        <CardDescription>
          {plan ? `Game #${plan.gameIndex + 1} untuk ${data.targetName}` : 'Belum ada rencana'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {!plan ? (
          <p className="text-muted-foreground">
            Rencana dihitung saat game selesai, bila ada akun bermode Pencapaian dan akun utama dipilih.
          </p>
        ) : (
          <>
            <div>
              <h3 className="mb-1.5 text-xs font-normal text-muted-foreground">Fokus</h3>
              {plan.focus?.length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {plan.focus.map((id) => (
                    <li key={id}>
                      <Badge variant="brand">{byId.get(id)?.name ?? id}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">Tidak ada fokus.</p>
              )}
            </div>
            {roomText ? (
              <div>
                <h3 className="mb-1 text-xs font-normal text-muted-foreground">Setelan room</h3>
                <p>{roomText}</p>
              </div>
            ) : null}
            {plan.manual?.length ? (
              <div>
                <h3 className="mb-1.5 text-xs font-normal text-muted-foreground">Perlu dikerjakan manual</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {plan.manual.map((id) => (
                    <li key={id}>
                      <Badge variant="outline">{byId.get(id)?.name ?? id}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {plan.notes?.length ? (
              <ul className="flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
                {plan.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Cell({ p, label }) {
  if (!p) {
    return (
      <span className="text-muted-foreground/60" role="img" aria-label={`${label}: belum terbaca`}>
        ·
      </span>
    );
  }
  if (p.done) {
    return (
      <span
        className="inline-flex size-6 items-center justify-center rounded-md bg-brand-soft text-brand"
        title={`Selesai${p.date ? ` ${p.date}` : ''}`}
        role="img"
        aria-label={`${label}: selesai${p.date ? ` ${p.date}` : ''}`}
      >
        <CheckIcon className="size-3.5" aria-hidden="true" />
      </span>
    );
  }
  if (p.total) {
    return (
      <span
        className="text-xs text-muted-foreground num"
        role="img"
        aria-label={`${label}: ${p.progress ?? 0} dari ${p.total}`}
      >
        {p.progress ?? 0}/{p.total}
      </span>
    );
  }
  return (
    <span className="text-muted-foreground" role="img" aria-label={`${label}: belum`}>
      –
    </span>
  );
}

function Matrix({ data, accounts }) {
  const { colorOf } = useRunner();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [open, setOpen] = useState(() => new Set());
  const [onlyOpen, setOnlyOpen] = useState(false);
  const labels = Object.keys(data.catalog[0]?.accounts ?? {});
  const cols = labels.length ? labels : accounts.map((a) => a.nick);
  const target = data.target;
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.catalog.filter((a) => {
      if (cat !== 'all' && a.category !== cat) return false;
      if (needle && !`${a.name} ${a.description}`.toLowerCase().includes(needle)) return false;
      if (onlyOpen) {
        const who = target ? [target] : cols;
        if (who.every((n) => a.accounts[n]?.done)) return false;
      }
      return true;
    });
  }, [data.catalog, q, cat, onlyOpen, target, cols]);
  const doneCount = (n) => data.catalog.filter((a) => a.accounts[n]?.done).length;
  const toggle = (id) =>
    setOpen((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const cats = [...new Set(data.catalog.map((a) => a.category))];
  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="gap-3 pb-4">
        <CardTitle>Buku pencapaian</CardTitle>
        <CardDescription>
          {data.catalog.length} pencapaian · {rows.length} tampil
          {target ? ` · kolom ${data.targetName} = akun utama` : ''}
        </CardDescription>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama atau syarat…"
              aria-label="Cari pencapaian"
              className="pl-8"
            />
          </div>
          <Select value={cat} onValueChange={setCat}>
            <SelectTrigger aria-label="Kategori" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectItem value="all">Semua kategori</SelectItem>
                {cats.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CATEGORY[c] ?? c}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={onlyOpen} onCheckedChange={setOnlyOpen} />
            Belum selesai{target ? ' (akun utama)' : ''}
          </label>
        </div>
      </CardHeader>
      <div className="relative max-h-[70vh] overflow-auto border-t">
        <table className="w-full caption-bottom border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-[1] bg-card">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-[2] min-w-[15rem] border-b bg-card px-4 py-2 text-left font-medium"
              >
                Pencapaian
              </th>
              <th scope="col" className="hidden border-b px-2 py-2 text-right font-medium md:table-cell">
                XP
              </th>
              {cols.map((n) => (
                <th
                  key={n}
                  scope="col"
                  className={`border-b px-2 py-2 text-center font-medium ${n === target ? 'bg-brand-soft' : ''}`}
                >
                  <span className="inline-flex max-w-[7rem] flex-col items-center gap-0.5">
                    <span className="flex max-w-full items-center gap-1.5">
                      <Swatch color={colorOf(n)} />
                      <span className="truncate">{n}</span>
                    </span>
                    <span className="text-xs font-normal text-muted-foreground num">
                      {doneCount(n)}/{data.catalog.length}
                    </span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!rows.length ? (
              <tr>
                <td colSpan={cols.length + 2} className="px-4 py-10 text-center text-muted-foreground">
                  Tidak ada pencapaian yang cocok dengan saringan.
                </td>
              </tr>
            ) : null}
            {rows.map((a) => {
              const isOpen = open.has(a.id);
              return (
                <Fragment key={a.id}>
                  <tr className="group hover:bg-muted/50">
                    <th
                      scope="row"
                      className="sticky left-0 border-b bg-card px-2 py-1.5 text-left font-normal group-hover:bg-muted"
                    >
                      <button
                        type="button"
                        onClick={() => toggle(a.id)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left"
                      >
                        <ChevronRightIcon
                          className={`size-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? 'rotate-90' : ''}`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block truncate">{a.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {CATEGORY[a.category] ?? a.category}
                          </span>
                        </span>
                        <span className="ml-auto flex shrink-0 gap-1">
                          {a.focus ? <Badge variant="brand">fokus</Badge> : null}
                          {a.manual ? <Badge variant="outline">manual</Badge> : null}
                        </span>
                      </button>
                    </th>
                    <td className="hidden border-b px-2 text-right text-muted-foreground num md:table-cell">
                      {a.xp ?? '–'}
                    </td>
                    {cols.map((n) => (
                      <td key={n} className={`border-b px-2 text-center ${n === target ? 'bg-brand-soft/50' : ''}`}>
                        <Cell p={a.accounts[n]} label={`${a.name}, ${n}`} />
                      </td>
                    ))}
                  </tr>
                  {isOpen ? (
                    <tr>
                      <td colSpan={cols.length + 2} className="border-b bg-muted/30 px-4 py-3">
                        <div className="flex max-w-3xl flex-col gap-2 pl-6 text-sm">
                          <p>{a.description}</p>
                          <p className="text-muted-foreground">
                            {AUTOMATABLE[a.automatable] ?? a.automatable}
                            {a.xp != null ? ` · ${a.xp} XP` : ''}
                            {a.note ? ` · ${a.note}` : ''}
                          </p>
                          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            {cols
                              .filter((n) => a.accounts[n])
                              .map((n) => {
                                const p = a.accounts[n];
                                return (
                                  <li key={n}>
                                    <span className="text-foreground">{n}</span>:{' '}
                                    {p.done
                                      ? `selesai${p.date ? ` ${p.date.slice(0, 10)}` : ''}`
                                      : p.total
                                        ? `${p.progress ?? 0}/${p.total}`
                                        : 'belum'}
                                  </li>
                                );
                              })}
                          </ul>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function Pencapaian() {
  const { achievements: data, profiles, accounts } = useRunner();
  const byId = useMemo(() => new Map((data?.catalog ?? []).map((a) => [a.id, a])), [data]);
  return (
    <>
      <PageHeader
        title="Pencapaian"
        description="Progres dibaca dari halaman profil tiap akun. Setel akun utama dan Kejar kalahkan Negara di sini."
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data ? <PlanCard data={data} byId={byId} /> : <Skeleton className="h-[220px] rounded-xl" />}
        <TargetSettings profiles={profiles} accounts={accounts} />
      </div>
      {!data ? (
        <Skeleton className="h-[480px] rounded-xl" />
      ) : data.catalog.length ? (
        <Matrix data={data} accounts={accounts} />
      ) : (
        <NoData title="Katalog pencapaian kosong" />
      )}
    </>
  );
}
