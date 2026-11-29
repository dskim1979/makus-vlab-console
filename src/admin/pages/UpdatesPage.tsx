import { useState } from 'react';
import { SLOTS, isOlder, updatesApi } from '../../api/updates';
import type { Release, SettingsInput, Slot, UpdatesOverview } from '../../api/updates';
import { HowTo } from '../../components/HowTo';
import { LoadState } from '../../components/LoadState';
import { ReleaseNotes, fileSize } from '../../components/ReleaseNotes';
import { SettingsStatus } from '../../components/SettingsShell';
import { useLoad } from '../../components/useLoad';
import { useI18n } from '../../i18n';

// 설정 > 업데이트 (engine: pegaprox/api/vlab_updates.py): this server's version and the newest
// release, how to update, the MOAVI Desk client on offer (GitHub, pinned or typed in), the oldest
// client still taken, and which client versions the users run.

type Notice = { kind: 'info' | 'error'; text: string } | null;
const errText = (e: unknown) => (e as Error).message;

function useL() {
  const { pick, lang } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  const when = (s: string | null | undefined) => (s ? new Date(s).toLocaleString(lang === 'ko' ? 'ko-KR' : 'en-US',
    { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '-');
  return { L, when };
}

export const SLOT_LABEL: Record<Slot, [string, string]> = {
  windows: ['Windows (MSI)', 'Windows (MSI)'], 'windows-exe': ['Windows (단일 exe)', 'Windows (single exe)'],
  'macos-arm64': ['macOS (Apple 실리콘)', 'macOS (Apple silicon)'], 'macos-x64': ['macOS (Intel)', 'macOS (Intel)'],
  android: ['Android (APK)', 'Android (APK)'],
};
const OS_LABEL: Record<string, string> = { windows: 'Windows', macos: 'macOS', android: 'Android' };

function NoticeBar({ notice }: { notice: Notice }) {
  return notice ? <div className={`alert small ${notice.kind === 'error' ? 'error' : 'info'}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</div> : null;
}

function Chip({ newer }: { newer: boolean }) {
  const { L } = useL();
  return newer ? <span className="chip chip-warn">{L('새 버전 있음', 'Update available')}</span> : <span className="chip chip-ok">{L('최신', 'Up to date')}</span>;
}

function Notes({ rel }: { rel: Release | null }) {
  const { L, when } = useL();
  if (!rel) return null;
  return (
    <details className="release-box">
      <summary>{L(`${rel.version} 바뀐 내용`, `What's new in ${rel.version}`)} <span className="muted small">· {when(rel.published_at)}</span></summary>
      <ReleaseNotes text={rel.notes} empty={L('노트 없음', 'No notes')} />
      {rel.url && <a className="small" href={rel.url} target="_blank" rel="noreferrer">{L('GitHub 릴리스 열기', 'Open the GitHub release')}</a>}
    </details>
  );
}

export function UpdatesPage() {
  const data = useLoad(updatesApi.overview);
  const [view, setView] = useState<UpdatesOverview | null>(null);
  return (
    <div className="panel-stack">
      <LoadState value={data} retry={data.reload}>
        {(d) => <Body d={view ?? d} onChange={setView} />}
      </LoadState>
    </div>
  );
}

function Body({ d, onChange }: { d: UpdatesOverview; onChange: (d: UpdatesOverview) => void }) {
  const { L, when } = useL();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  async function check() {
    setBusy(true); setNotice(null);
    try { onChange(await updatesApi.check()); setNotice({ kind: 'info', text: L('GitHub에서 다시 읽었습니다.', 'Read from GitHub again.') }); }
    catch (e) { setNotice({ kind: 'error', text: errText(e) }); } finally { setBusy(false); }
  }
  const errs = Object.entries(d.errors);
  return (
    <>
      <section className="panel">
        <div className="panel-head" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h3 className="panel-title">{L('업데이트', 'Updates')}</h3>
            <p className="muted small">{L('GitHub 릴리스에서 새 버전을 하루 한 번 확인합니다.', 'New versions are read from GitHub releases once a day.')}</p>
          </div>
          <button type="button" className="btn" disabled={busy || d.air_gap} onClick={check}>{busy ? L('확인 중…', 'Checking…') : L('지금 확인', 'Check now')}</button>
        </div>
        <SettingsStatus items={[
          { label: L('마지막 확인', 'Last checked'), value: when(d.checked_at) },
          { label: L('자동 확인', 'Daily check'), value: d.air_gap ? L('폐쇄망 모드라 꺼짐', 'Off (air-gap mode)') : d.settings.auto_check ? L('켜짐', 'On') : L('꺼짐', 'Off'),
            tone: d.air_gap || !d.settings.auto_check ? 'off' : 'ok' },
          { label: L('클라이언트 출처', 'Client source'), value: d.settings.client_source === 'manual' ? L('직접 입력', 'Typed in')
            : d.settings.client_pin ? L(`GitHub ${d.settings.client_pin} 고정`, `GitHub, pinned ${d.settings.client_pin}`) : L('GitHub 최신', 'GitHub, newest') },
        ]} />
        {errs.length > 0 && <div className="alert small error" role="alert">{errs.map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>}
        <NoticeBar notice={notice} />
      </section>
      <ServerPanel d={d} />
      <ClientPanel d={d} onChange={onChange} />
      <DistributionPanel d={d} />
    </>
  );
}

function ServerPanel({ d }: { d: UpdatesOverview }) {
  const { L } = useL();
  const s = d.server;
  const consoleNow = __APP_VERSION__;
  const target = s.latest?.version ?? '';
  const consoleNewer = !!d.console.latest && isOlder(consoleNow, d.console.latest.version);
  return (
    <section className="panel">
      <h3 className="panel-title">{L('서버 (엔진 · 콘솔)', 'Server (engine and console)')}</h3>
      <div className="table-scroll">
        <table className="table compact-head">
          <thead><tr><th>{L('구성 요소', 'Component')}</th><th>{L('현재', 'Running')}</th><th>{L('최신', 'Newest')}</th><th /></tr></thead>
          <tbody>
            <tr><td>{L('엔진', 'Engine')} <span className="muted small">{d.repos.server}</span></td><td className="strong">{s.current_version}</td>
              <td>{s.latest?.version ?? '-'}</td><td>{s.latest && <Chip newer={s.update_available} />}</td></tr>
            <tr><td>{L('콘솔 · 포털', 'Console and portal')} <span className="muted small">{d.repos.console}</span></td><td className="strong">{consoleNow}</td>
              <td>{d.console.latest?.version ?? '-'}</td><td>{d.console.latest && <Chip newer={consoleNewer} />}</td></tr>
          </tbody>
        </table>
      </div>
      <Notes rel={s.latest} />
      <HowTo label={L('업데이트 방법', 'How to update')}>
        <p>{L('엔진과 콘솔은 같은 버전으로 함께 올립니다. 서버에서:', 'Update the engine and the console to the same version. On the server:')}</p>
        <pre className="job-output snippet">{[
          `cd ~/vlab/makus-vlab && git fetch --tags && git checkout v${target || 'X.Y.Z'}`,
          `cd ~/vlab/makus-vlab-console && git fetch --tags && git checkout v${target || 'X.Y.Z'}`,
          'cd deploy && docker compose up -d --build',
        ].join('\n')}</pre>
        <ul>
          <li>{L('HA 그룹이면 대기 서버부터 하나씩 올립니다.', 'In an HA group, update the standby servers first, one at a time.')}</li>
          <li>{L('폐쇄망: 외부에서 받은 두 저장소(태그)를 옮겨 와 같은 명령을 실행합니다.', 'Air-gapped: bring both repositories (at the tag) in, then run the same commands.')}</li>
          <li>{L('릴리스 노트의 "업데이트할 때"를 먼저 확인하세요.', 'Read the "업데이트할 때" part of the notes first.')}</li>
        </ul>
      </HowTo>
    </section>
  );
}

function ClientPanel({ d, onChange }: { d: UpdatesOverview; onChange: (d: UpdatesOverview) => void }) {
  const { L, when } = useL();
  const [s, setS] = useState(d.settings);
  const [minV, setMinV] = useState(d.client.min_version);
  const [mode, setMode] = useState<'latest' | 'pin' | 'manual'>(d.settings.client_source === 'manual' ? 'manual' : d.settings.client_pin ? 'pin' : 'latest');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const rel = d.client.latest;
  const belowMin = d.distribution.filter((g) => minV && isOlder(g.version, minV)).reduce((n, g) => n + g.users, 0);
  async function save() {
    setBusy(true); setNotice(null);
    const b: SettingsInput = { auto_check: s.auto_check, client_source: mode === 'manual' ? 'manual' : 'github',
      client_pin: mode === 'pin' ? s.client_pin : '', manual: s.manual, min_version: minV };
    try { const nd = await updatesApi.save(b); onChange(nd); setS(nd.settings); setMinV(nd.client.min_version); setNotice({ kind: 'info', text: L('저장했습니다.', 'Saved.') }); }
    catch (e) { setNotice({ kind: 'error', text: errText(e) }); } finally { setBusy(false); }
  }
  const setDl = (slot: Slot, url: string) => setS({ ...s, manual: { ...s.manual, downloads: { ...s.manual.downloads, [slot]: url } } });
  return (
    <section className="panel form">
      <h3 className="panel-title">{L('전용 클라이언트', 'MOAVI Desk client')}</h3>
      <p className="muted small">{rel
        ? L(`사용자에게 ${rel.version}을(를) 안내합니다.`, `Users are offered ${rel.version}.`)
        : L('안내할 버전이 없습니다.', 'No version to offer.')}</p>
      {rel && (
        <div className="table-scroll">
          <table className="table compact-head">
            <thead><tr><th>OS</th><th>{L('파일', 'File')}</th><th>{L('크기', 'Size')}</th></tr></thead>
            <tbody>
              {SLOTS.filter((x) => rel.downloads[x]).map((x) => (
                <tr key={x}><td>{L(...SLOT_LABEL[x])}</td>
                  <td><a href={rel.downloads[x]!.url} target="_blank" rel="noreferrer">{rel.downloads[x]!.name || rel.downloads[x]!.url}</a></td>
                  <td>{fileSize(rel.downloads[x]!.size) || '-'}</td></tr>
              ))}
              {!SLOTS.some((x) => rel.downloads[x]) && <tr><td colSpan={3} className="muted">{L('설치 파일 주소가 없습니다.', 'No installer addresses.')}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <Notes rel={rel} />

      <div className="form-row form-row-three">
        <label><span>{L('가져오기', 'Source')}</span>
          <select id="up-source" value={mode} onChange={(e) => {
            const m = e.target.value as typeof mode;
            setMode(m);
            if (m === 'pin' && !s.client_pin) setS({ ...s, client_pin: d.client.github?.version ?? '' });
          }}>
            <option value="latest">{L('GitHub 최신 릴리스', 'GitHub, newest release')}</option>
            <option value="pin">{L('GitHub 특정 버전 고정', 'GitHub, one version')}</option>
            <option value="manual">{L('직접 입력 (폐쇄망)', 'Typed in (air-gapped)')}</option>
          </select></label>
        {mode === 'pin' && (
          <label><span>{L('고정할 버전', 'Pinned version')}</span>
            <input id="up-pin" value={s.client_pin} placeholder="1.1.10" onChange={(e) => setS({ ...s, client_pin: e.target.value.trim() })} /></label>
        )}
        <label><span>{L('최소 버전', 'Minimum version')}</span>
          <input id="up-min" value={minV} placeholder="1.1.8" onChange={(e) => setMinV(e.target.value.trim())} />
          {minV && <small className={belowMin ? 't-warn' : 'muted'}>{L(`${belowMin}명이 이보다 낮습니다`, `${belowMin} users are below it`)}</small>}
        </label>
      </div>

      {mode === 'manual' && (
        <div className="subpanel">
          <div className="form-row form-row-three">
            <label><span>{L('버전', 'Version')}</span><input id="up-mver" value={s.manual.version} placeholder="1.1.11" onChange={(e) => setS({ ...s, manual: { ...s.manual, version: e.target.value.trim() } })} /></label>
            <label><span>{L('배포일', 'Released')}</span><input id="up-mdate" type="date" value={s.manual.published_at.slice(0, 10)} onChange={(e) => setS({ ...s, manual: { ...s.manual, published_at: e.target.value } })} /></label>
          </div>
          {SLOTS.map((x) => (
            <label key={x}><span>{L(...SLOT_LABEL[x])}</span>
              <input id={`up-dl-${x}`} value={s.manual.downloads[x]} placeholder="https://files.example.local/moavi/" onChange={(e) => setDl(x, e.target.value.trim())} /></label>
          ))}
          <label><span>{L('바뀐 내용', 'Release notes')}</span>
            <textarea id="up-mnotes" rows={5} value={s.manual.notes} placeholder={'## 새 기능\n- ...'} onChange={(e) => setS({ ...s, manual: { ...s.manual, notes: e.target.value } })} /></label>
        </div>
      )}

      <label className="check"><input type="checkbox" checked={s.auto_check} onChange={(e) => setS({ ...s, auto_check: e.target.checked })} />
        <span>{L('하루 한 번 GitHub 확인', 'Check GitHub once a day')}</span></label>

      <HowTo>
        <ul>
          <li>{L('클라이언트는 시작할 때와 6시간마다 새 버전을 묻습니다.', 'Clients ask at start and every 6 hours.')}</li>
          <li>{L('Windows는 MSI를 받아 사용자 확인 뒤 설치합니다. macOS·Android는 파일을 엽니다.', 'Windows downloads the MSI and installs it once the user agrees; macOS and Android open the file.')}</li>
          <li>{L('최소 버전보다 낮으면 로그인 전에 업데이트를 안내합니다.', 'Below the minimum, the update is required before sign-in.')}</li>
          <li>{L('폐쇄망: 설치 파일을 내부 웹 서버에 올리고 주소를 직접 입력합니다.', 'Air-gapped: put the installers on an internal web server and type the addresses.')}</li>
          <li>{L(`마지막 GitHub 확인 ${when(d.checked_at)}`, `Last GitHub check ${when(d.checked_at)}`)}</li>
        </ul>
      </HowTo>
      <NoticeBar notice={notice} />
      <div className="toolbar"><button type="button" className="btn primary" disabled={busy} onClick={save}>{L('저장', 'Save')}</button></div>
    </section>
  );
}

function DistributionPanel({ d }: { d: UpdatesOverview }) {
  const { L, when } = useL();
  const stateChip = (st: string) => st === 'old' ? <span className="chip chip-danger">{L('최소 미만', 'Below minimum')}</span>
    : st === 'update' ? <span className="chip chip-warn">{L('업데이트 필요', 'Needs update')}</span> : <span className="chip chip-ok">{L('최신', 'Current')}</span>;
  const max = Math.max(1, ...d.distribution.map((g) => g.users));
  return (
    <section className="panel">
      <h3 className="panel-title">{L('사용자 클라이언트', "Users' clients")}</h3>
      <p className="muted small">{L(`최근 ${d.seen_days}일 동안 로그인한 클라이언트입니다.`, `Clients that signed in during the last ${d.seen_days} days.`)}</p>
      <div className="stats">
        <div className="stat static"><span className="stat-label">{L('사용자', 'Users')}</span><span className="stat-value">{d.users.total}</span></div>
        <div className="stat static"><span className="stat-label">{L('업데이트 필요', 'Need an update')}</span><span className="stat-value">{d.users.outdated}</span></div>
        <div className="stat static"><span className="stat-label">{L('최소 버전 미만', 'Below the minimum')}</span><span className="stat-value">{d.users.below_min}</span></div>
      </div>
      <div className="table-scroll">
        <table className="table compact-head">
          <thead><tr><th>OS</th><th>{L('버전', 'Version')}</th><th>{L('사용자', 'Users')}</th><th /><th>{L('상태', 'State')}</th><th>{L('마지막 로그인', 'Last seen')}</th></tr></thead>
          <tbody>
            {d.distribution.map((g) => (
              <tr key={`${g.os}-${g.version}`}>
                <td>{OS_LABEL[g.os] ?? g.os}</td><td className="strong">{g.version}</td><td>{g.users}</td>
                <td className="dist-bar-cell"><span className={`dist-bar st-${g.state}`} style={{ width: `${Math.round((g.users / max) * 100)}%` }} /></td>
                <td>{stateChip(g.state)}</td><td className="muted small">{when(g.last_seen)}</td>
              </tr>
            ))}
            {!d.distribution.length && <tr><td colSpan={6} className="muted">{L('아직 기록이 없습니다.', 'Nothing yet.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
