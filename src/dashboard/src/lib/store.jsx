// Satu sumber data untuk semua halaman: polling API dengan interval yang sama seperti dashboard lama
// (state 2 dtk, riwayat 30 dtk / 3 dtk selagi dimuat) + profil & pencapaian (10 dtk).
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePoll } from '@/lib/api';
import { gameRunning, issuesOf, pushTrajectory, sameName } from '@/lib/derive';

const Ctx = createContext(null);
export const useRunner = () => useContext(Ctx);

const SLOTS = 8;
const NEUTRAL = 'var(--muted-foreground)';

export function RunnerProvider({ children }) {
  const state = usePoll('/api/state', 2000);
  const loadingHist = useRef(false);
  const histMs = useRef(() => (loadingHist.current ? 3000 : 30000)).current;
  const history = usePoll('/api/history', histMs);
  loadingHist.current = Boolean(history.data?.loading);
  const profiles = usePoll('/api/profiles', 10000);
  const achievements = usePoll('/api/achievements', 10000);
  const [trajectory, setTrajectory] = useState(null);
  const reloads = useRef([]);
  reloads.current = [profiles.reload, achievements.reload];

  const st = state.data;
  const tb = st?.table?.data ?? null;
  useEffect(() => setTrajectory((prev) => pushTrajectory(prev, tb)), [tb]);

  const value = useMemo(() => {
    const accounts = st?.accounts ?? [];
    const running = gameRunning(tb);
    const issues = new Map(accounts.map((a) => [a.nick, issuesOf(a, st, running)]));
    // Warna mengikuti akun (urutan tetap dari runner), bukan peringkat. Pemain lain = netral.
    const color = new Map(accounts.map((a, i) => [a.nick, `var(--chart-${(i % SLOTS) + 1})`]));
    const colorOf = (nameOrNick) => {
      if (color.has(nameOrNick)) return color.get(nameOrNick);
      const a = accounts.find((x) => sameName(x.name, nameOrNick) || sameName(x.nick, nameOrNick));
      return a ? color.get(a.nick) : NEUTRAL;
    };
    const accountOf = (playerName) =>
      accounts.find((a) => sameName(a.name, playerName) || sameName(a.nick, playerName));
    return {
      st,
      tb,
      tableTs: st?.table?.ts ?? null,
      accounts,
      running,
      issues,
      colorOf,
      accountOf,
      offline: state.error,
      offlineSince: state.since,
      loaded: Boolean(st),
      history: history.data,
      profiles: profiles.data,
      reloadProfiles: () => reloads.current.forEach((f) => f()),
      achievements: achievements.data,
      trajectory,
    };
  }, [st, tb, state.error, state.since, history.data, profiles.data, achievements.data, trajectory]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
