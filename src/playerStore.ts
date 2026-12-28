// The public launch retired the two test shops' history, including their
// leaderboard lookups. Keep this namespace stable across future releases.
// A tab still running the old client can only write to the retired keys.
const retired = ['save', 'bests', 'runs', 'tut', 'name', 'lastBoard3', 'lastBoard5'];
type StorageAccess = Pick<Storage,'getItem'|'setItem'|'removeItem'>;

export function playerStore(trial: boolean, storage: () => StorageAccess = () => localStorage) {
  const prefix = trial ? 'crc.try.' : 'crc.';
  const key = (k: string) => prefix + (retired.includes(k) || k.startsWith('lastBoard') ? 'launch.' : '') + k;
  // Restricted browsers can block storage entirely. A failed cleanup must
  // never make old progress eligible for import or stop the game loading.
  for (const k of retired) {
    try { storage().removeItem(prefix + k); } catch { /* private mode */ }
  }
  return {
    get(k: string) { try { return storage().getItem(key(k)); } catch { return null; } },
    set(k: string, value: string) {
      try { storage().setItem(key(k), value); return true; } catch { return false; }
    },
    remove(k: string) { try { storage().removeItem(key(k)); } catch { /* private mode */ } }
  };
}
