// Spanduk masalah global (di bawah judul tiap halaman): runner offline, akan berhenti, akun bermasalah,
// pengaturan menunggu, data meja basi.
import { ChartLineIcon, CircleStopIcon, Settings2Icon } from 'lucide-react';
import { sendControl } from '@/components/bits';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ago, hhmm } from '@/lib/api';
import { visibleName, worst } from '@/lib/derive';
import { useRunner } from '@/lib/store';

export default function Banners({ all = false }) {
  const { st, accounts, issues, offline, offlineSince, tableTs } = useRunner();
  const out = [];
  if (offline) {
    out.push(
      <Alert key="off" variant="bad">
        <CircleStopIcon aria-hidden="true" />
        <AlertTitle>Runner tidak terjangkau sejak {hhmm(offlineSince)}</AlertTitle>
        <AlertDescription>Data di bawah adalah data terakhir. Halaman mencoba lagi tiap 2 detik.</AlertDescription>
      </Alert>,
    );
  }
  if (!st) return out.length ? <div className="flex flex-col gap-2">{out}</div> : null;
  if (st.idle) {
    out.push(
      <Alert key="idle" variant="warn">
        <Settings2Icon aria-hidden="true" />
        <AlertTitle>Bot belum jalan</AlertTitle>
        <AlertDescription>
          Atur akun yang ikut main, mode, dan host di Pengaturan, lalu tekan Mulai bot ({st.roster?.length ?? 0} akun ={' '}
          {st.roster?.length ?? 0} jendela).
        </AlertDescription>
        <AlertAction>
          <Button size="xs" onClick={() => sendControl('semua', 'start')}>
            Mulai bot
          </Button>
        </AlertAction>
      </Alert>,
    );
  }
  if (st.stopPending) {
    out.push(
      <Alert key="stop" variant="warn">
        <CircleStopIcon aria-hidden="true" />
        <AlertTitle>Runner berhenti setelah game ini selesai</AlertTitle>
        <AlertDescription>Bot tetap main sampai layar hasil.</AlertDescription>
        <AlertAction>
          <Button size="xs" variant="outline" onClick={() => sendControl('semua', 'cancelStop')}>
            Batalkan berhenti
          </Button>
        </AlertAction>
      </Alert>,
    );
  }
  const bad = all ? accounts.filter((a) => worst(issues.get(a.nick) ?? []) === 'bad') : [];
  if (bad.length) {
    out.push(
      <Alert key="bad" variant="bad">
        <CircleStopIcon aria-hidden="true" />
        <AlertTitle>{bad.length} akun bermasalah</AlertTitle>
        <AlertDescription>
          <span>
            {bad.map((a, i) => (
              <span key={a.nick}>
                {i ? ', ' : ''}
                <a className="font-medium text-foreground underline" href={`#akun/${encodeURIComponent(a.nick)}`}>
                  {a.name ? visibleName(a.name, a.nick) : a.nick}
                </a>{' '}
                ({issues.get(a.nick)[0][1]})
              </span>
            ))}
          </span>
        </AlertDescription>
      </Alert>,
    );
  }
  const stale = all ? accounts.filter((a) => a.stale) : [];
  if (stale.length) {
    out.push(
      <Alert key="stale" variant="warn">
        <Settings2Icon aria-hidden="true" />
        <AlertTitle>Pengaturan baru menunggu {stale.length} akun</AlertTitle>
        <AlertDescription>
          {st.applyPending
            ? 'Diterapkan otomatis setelah game ini selesai.'
            : 'Akun yang berubah di-restart di antara game saat kamu menerapkannya.'}
        </AlertDescription>
        {st.applyPending ? null : (
          <AlertAction>
            <Button size="xs" variant="outline" onClick={() => sendControl('semua', 'applyConfig')}>
              Terapkan
            </Button>
          </AlertAction>
        )}
      </Alert>,
    );
  }
  if (all && tableTs && st.table?.data?.phase && st.table.data.phase !== 'game_over' && st.now - tableTs > 30000) {
    out.push(
      <Alert key="old" variant="warn">
        <ChartLineIcon aria-hidden="true" />
        <AlertTitle>Data meja terakhir {ago(st.now - tableTs)}</AlertTitle>
        <AlertDescription>Tidak ada snapshot baru dari bot; cek akun di halaman Akun.</AlertDescription>
      </Alert>,
    );
  }
  return out.length ? <div className="flex flex-col gap-2">{out}</div> : null;
}
