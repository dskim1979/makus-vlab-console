// What the 정보 dialog and the user menu say about updates: an admin is told of a newer server
// (engine or console) or client release, a user of a newer client for this browser's OS than the
// one they last signed in with. Read once per page load (engine: pegaprox/api/vlab_updates.py).
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { browserOs, isOlder, updatesApi } from '../api/updates';
import type { MyClient, UpdatesOverview } from '../api/updates';

export type UpdateNotice =
  | { kind: 'admin'; serverNew: string; consoleNew: string; clientLatest: string; checkedAt: string; airGap: boolean; any: boolean }
  | { kind: 'user'; client: MyClient; any: boolean };

let adminCache: Promise<UpdatesOverview> | null = null;
let userCache: Promise<MyClient> | null = null;
let cachedFor: string | undefined;   // the account the answers are of: another signing in here reads again

export function useUpdateNotice(isAdmin: boolean): UpdateNotice | null {
  const { user } = useAuth();
  const who = user?.username;
  const [n, setN] = useState<UpdateNotice | null>(null);
  useEffect(() => {
    let live = true;
    if (cachedFor !== who) { adminCache = null; userCache = null; cachedFor = who; }
    setN(null);
    if (isAdmin) {
      adminCache ??= updatesApi.overview();
      adminCache.then((d) => {
        if (!live) return;
        const serverNew = d.server.update_available && d.server.latest ? d.server.latest.version : '';
        const consoleNew = d.console.latest && isOlder(__APP_VERSION__, d.console.latest.version) ? d.console.latest.version : '';
        setN({ kind: 'admin', serverNew, consoleNew, clientLatest: d.client.latest?.version ?? '', checkedAt: d.checked_at,
          airGap: d.air_gap, any: !!(serverNew || consoleNew) });
      }).catch(() => { adminCache = null; });
    } else {
      const { os, arch } = browserOs();
      if (!os) return undefined;
      userCache ??= updatesApi.myClient(os, arch);
      userCache.then((c) => { if (live) setN({ kind: 'user', client: c, any: c.update_available }); }).catch(() => { userCache = null; });
    }
    return () => { live = false; };
  }, [isAdmin, who]);
  return n;
}
