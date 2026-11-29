import { useEffect, useState } from 'react';
import { browserOs, updatesApi } from '../api/updates';
import type { MyClient } from '../api/updates';
import { Icon } from '../components/Icon';
import { ReleaseNotes, fileSize } from '../components/ReleaseNotes';
import { useI18n } from '../i18n';

// The portal's MOAVI Desk client notice: when the client this user last signed in with on this
// browser's OS is older than the one on offer, its new version, what changed and the installer
// for this OS (engine: GET /api/vlab/me/client). Closed, it stays closed for that version.

const KEY = 'moavi.clientUpdate.closed';
const closedFor = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

export function useMyClient() {
  const [c, setC] = useState<MyClient | null>(null);
  useEffect(() => {
    let live = true;
    const { os, arch } = browserOs();
    if (!os) return undefined;
    updatesApi.myClient(os, arch).then((x) => { if (live) setC(x); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return c;
}

export function ClientUpdateBar({ c }: { c: MyClient | null }) {
  const { pick } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  const [closed, setClosed] = useState(closedFor);
  const [notes, setNotes] = useState(false);
  if (!c || !c.update_available || (!c.required && closed === c.latest_version)) return null;
  const d = c.download;
  const kind = d ? (d.slot === 'windows' ? 'MSI' : d.slot === 'android' ? 'APK' : d.slot.startsWith('macos') ? 'DMG' : 'EXE') : '';
  function close() {
    try { localStorage.setItem(KEY, c!.latest_version); } catch { /* private window */ }
    setClosed(c!.latest_version);
  }
  return (
    <div className={`alert ${c.required ? 'warn' : 'info'} client-update-bar`} role="status">
      <div className="client-update">
        <Icon name="download" size={18} />
        <span className="grow">
          <strong>{L(`전용 클라이언트 ${c.latest_version}이(가) 나왔습니다.`, `MOAVI Desk ${c.latest_version} is out.`)}</strong>{' '}
          <span>{c.required
            ? L(`지금 ${c.version} — 업데이트해야 로그인됩니다.`, `You have ${c.version}; update it to sign in.`)
            : L(`지금 ${c.version}`, `You have ${c.version}`)}</span>
        </span>
        {c.notes && <button type="button" className="btn-ghost small-btn" aria-expanded={notes} onClick={() => setNotes((n) => !n)}>{L('바뀐 내용', "What's new")}</button>}
        {d && <a className="btn primary small-btn" href={d.url} target="_blank" rel="noopener noreferrer">
          {L('내려받기', 'Download')} <span className="small">{kind}{d.size ? ` · ${fileSize(d.size)}` : ''}</span></a>}
        {!c.required && <button type="button" className="btn-ghost small-btn" aria-label={L('닫기', 'Close')} onClick={close}>×</button>}
      </div>
      {notes && <ReleaseNotes text={c.notes} />}
    </div>
  );
}
