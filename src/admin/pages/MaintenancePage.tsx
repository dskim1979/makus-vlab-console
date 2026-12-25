import { useEffect, useState } from 'react';
import { adminApi } from '../../api/admin';
import { maintApi } from '../../api/maintenance';
import type { ItemState, MaintItem, MaintJob, MaintJobInput, MaintRun, VmTarget } from '../../api/maintenance';
import { Dialog } from '../../components/Dialog';
import { HowTo } from '../../components/HowTo';
import { Icon } from '../../components/Icon';
import { LoadState } from '../../components/LoadState';
import { SettingsStatus } from '../../components/SettingsShell';
import { useLoad } from '../../components/useLoad';
import { useI18n } from '../../i18n';

// 데스크톱 > 유지 관리 작업 (engine: pegaprox/api/vlab_maint.py): Windows Update and Defender scans at
// set times, no more VMs at once than the job allows, in order.

type Notice = { kind: 'info' | 'error'; text: string } | null;
const errText = (e: unknown) => (e as Error).message;
const DAYS_KO = ['월', '화', '수', '목', '금', '토', '일'];
const DAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function useL() {
  const { pick, lang } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  const when = (s: string | null | undefined) => (s ? new Date(s).toLocaleString(lang === 'ko' ? 'ko-KR' : 'en-US',
    { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '-');
  const days = lang === 'ko' ? DAYS_KO : DAYS_EN;
  return { L, when, days };
}

function kindText(L: (k: string, e: string) => string, j: { kind: string; scan_type: string }) {
  if (j.kind === 'update') return L('Windows 업데이트', 'Windows Update');
  return j.scan_type === 'full' ? L('전체 검사', 'Full scan') : L('빠른 검사', 'Quick scan');
}

function scheduleText(L: (k: string, e: string) => string, days: string[], j: MaintJob) {
  const span = `${j.start_time}–${j.end_time}`;
  if (j.repeat === 'daily') return L(`매일 ${span}`, `Daily ${span}`);
  if (j.repeat === 'weekly') return L(`매주 ${j.days.map((d) => days[d]).join('·')} ${span}`, `Weekly ${j.days.map((d) => days[d]).join(', ')} ${span}`);
  return `${j.run_date} ${span}`;
}

export function StateChip({ state }: { state: ItemState | 'running' | 'done' }) {
  const { L } = useL();
  const m: Record<string, [string, string, string]> = {
    queued: ['', '대기', 'Waiting'], running: ['chip-info', '실행 중', 'Running'], done: ['chip-ok', '완료', 'Done'],
    failed: ['chip-danger', '실패', 'Failed'], skipped: ['chip-warn', '건너뜀', 'Skipped'],
  };
  const [cls, ko, en] = m[state] ?? ['', state, state];
  return <span className={`chip ${cls}`}>{L(ko, en)}</span>;
}

const CODE_KO: Record<string, string> = {
  BUSY: '사용 중', NOT_RUNNING: 'VM 꺼짐', NO_AGENT: '게스트 에이전트 응답 없음', NOT_WINDOWS: 'Windows 아님', NO_VM: 'VM 없음',
  NO_CLUSTER: '클러스터 연결 안 됨', SCAN_BUSY: '이미 검사 중 · 5분 뒤 다시', WINDOW_END: '시간 끝남', STOPPED: '중지됨', TIMEOUT: '시간 초과로 중단', LOST: '결과 못 받음',
  START_FAILED: '시작 실패', AGENT_EXEC_DISABLED: '에이전트가 명령 실행을 막음', NO_RESULT: '결과 없음', FAILED: '실패',
};

function itemText(L: (k: string, e: string) => string, i: MaintItem) {
  const r = i.result ?? {};
  if (i.state === 'done') {
    if (r.method === 'usoclient') return L('UsoClient로 설치 요청', 'Asked UsoClient to install');
    if (r.found !== undefined) return r.found ? L(`${r.installed ?? 0}/${r.found}개 설치`, `${r.installed ?? 0}/${r.found} installed`) : L('설치할 업데이트 없음', 'Up to date');
    if (r.threats !== undefined) return r.threats ? L(`위협 ${r.threats}건: ${(r.threat_names ?? []).join(', ')}`, `${r.threats} threat(s): ${(r.threat_names ?? []).join(', ')}`) : L('위협 없음', 'No threats');
    return i.detail;
  }
  if (i.state === 'running') return i.detail.startsWith('disconnected:') ? L('연결 끊김 · 진행', 'Disconnected · running') : '';
  const code = CODE_KO[i.code];
  const who = i.detail.replace(/^signed in: /, '').replace(/ - put off$/, '').replace(/ until the end of the window$/, '');
  const hm = i.busy_since ? new Date(i.busy_since).toTimeString().slice(0, 5) : '';
  if (i.state === 'queued' && code && i.code !== 'BUSY') return L(`기다리는 중: ${code}`, `Waiting: ${i.detail}`);
  if (i.state === 'queued') return i.code === 'BUSY' ? L(`사용 중(${who}) · ${hm}부터 기다리는 중`, `In use (${who}) · waiting since ${hm}`) : '';
  if (i.state === 'skipped' && i.code === 'BUSY') return L(`사용 중이라 건너뜀(${who})`, `Skipped, in use (${who})`);
  return code ? L(code + (i.detail && !['BUSY', 'NOT_RUNNING', 'WINDOW_END', 'STOPPED', 'NOT_WINDOWS'].includes(i.code) ? `: ${i.detail}` : ''), `${i.code}: ${i.detail}`) : i.detail;
}

export function MaintenancePage() {
  const { L, when, days } = useL();
  const ov = useLoad(maintApi.overview);
  const [editing, setEditing] = useState<MaintJob | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const running = ov.state === 'ok' && ov.data.runs.some((r) => r.state === 'running');
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(ov.reload, 5000);
    return () => clearInterval(t);
  }, [running, ov.reload]);
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setNotice(null);
    try { await fn(); if (ok) setNotice({ kind: 'info', text: ok }); } catch (e) { setNotice({ kind: 'error', text: errText(e) }); }
    ov.reload();
  };
  return (
    <LoadState value={ov} retry={ov.reload}>
      {(d) => {
        const active = d.runs.filter((r) => r.state === 'running');
        const shown = open ?? active[0]?.id ?? null;
        return (
          <>
            <p className="muted small page-intro">{L('Windows 업데이트 · 바이러스 검사를 정한 시간에 몇 대씩 나눠 돌립니다.', 'Windows Update and virus scans at set times, a few VMs at a time.')}</p>
            <HowTo>
              <ul style={{ margin: '4px 0', paddingLeft: 20 }}>
                <li>{L('동시 실행 수: 이 작업이 한 번에 돌리는 VM 수(전체)와, 한 노드에서 같이 도는 VM 수(모든 작업 합계)입니다. 디스크 · SAN이 몰리지 않게 작게 두세요.', 'At once: VMs this job runs together (total) and VMs on one node across all jobs. Keep them small so disks and the SAN are not swamped.')}</li>
                <li>{L('VM은 목록 순서대로 차례가 옵니다. 시간이 끝나면 남은 VM은 건너뛰고, 도는 검사는 멈춥니다. 설치 중인 업데이트는 끝까지 둡니다.', 'VMs go in list order. At the end time the rest are skipped and running scans stop; an update install is left to finish.')}</li>
                <li>{L('사용 중 = 화면 앞에 있거나 RDP가 연결된 Windows 세션. 연결만 끊긴 세션은 사용 중이 아니지만, 재시작은 그 세션이 로그아웃할 때까지 기다립니다. 미루기는 시간 안에서 다시 시도합니다.', 'In use = an active Windows session (at the screen or a live RDP connection). A disconnected session is not, but a restart waits for it to sign out. Put off retries within the window.')}</li>
                <li>{L('업데이트는 Windows Update API(COM)로 설치합니다(PSWindowsUpdate 불필요). 검사는 Microsoft Defender(Start-MpScan)입니다.', 'Updates go through the Windows Update API (COM, no PSWindowsUpdate); scans through Microsoft Defender (Start-MpScan).')}</li>
                <li>{L('게스트 에이전트(qemu-guest-agent)가 도는 Windows VM만 대상입니다. 시각은 서버 시각 기준입니다', 'Only Windows VMs with the guest agent running. Times are the server\'s')} ({when(d.server_time)}{d.server_zone ? `, ${d.server_zone}` : ''}).</li>
              </ul>
            </HowTo>
            <div className="toolbar">
              <button type="button" className="btn primary" onClick={() => setEditing('new')}><Icon name="plus" size={16} />{L('예약 만들기', 'New job')}</button>
              <button type="button" className="btn" onClick={ov.reload}><Icon name="refresh" size={16} />{L('새로 고침', 'Refresh')}</button>
            </div>
            <SettingsStatus items={[
              { label: L('예약', 'Jobs'), value: String(d.jobs.length) },
              { label: L('실행 중', 'Running'), value: String(active.length), tone: active.length ? 'ok' : undefined },
              { label: L('최근 실패 VM', 'Recent failed VMs'), value: String(d.runs.slice(0, 10).reduce((n, r) => n + r.counts.failed, 0)),
                tone: d.runs.slice(0, 10).some((r) => r.counts.failed) ? 'warn' : undefined },
              { label: L('재시작 필요', 'Restart needed'), value: String(d.runs.slice(0, 10).reduce((n, r) => n + r.counts.reboot, 0)) },
            ]} />
            {notice && <div className={`alert small ${notice.kind === 'error' ? 'error' : 'info'}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</div>}

            <section className="panel">
              <h2 className="section-title">{L('예약', 'Jobs')}</h2>
              {d.jobs.length === 0 ? <div className="empty"><p>{L('예약된 작업이 없습니다.', 'No jobs yet.')}</p></div> : (
                <div className="table-scroll"><table className="table compact-head">
                  <thead><tr><th>{L('이름', 'Name')}</th><th>{L('작업', 'Task')}</th><th>{L('대상', 'Targets')}</th><th>{L('일정', 'Schedule')}</th>
                    <th>{L('동시', 'At once')}</th><th>{L('다음 실행', 'Next')}</th><th /></tr></thead>
                  <tbody>{d.jobs.map((j) => (
                    <tr key={j.id}>
                      <td className="strong">{j.name}{!j.enabled && <span className="chip chip-gap">{L('꺼짐', 'off')}</span>}</td>
                      <td>{kindText(L, j)}</td>
                      <td className="small">{j.target_type === 'pools' ? L(`풀 ${j.targets.length}개`, `${j.targets.length} pool(s)`) : L(`VM ${j.targets.length}대`, `${j.targets.length} VM(s)`)}</td>
                      <td className="small">{scheduleText(L, days, j)}</td>
                      <td className="small">{L(`${j.max_total}대 · 노드당 ${j.max_per_node}`, `${j.max_total} · ${j.max_per_node}/node`)}</td>
                      <td className="small">{j.next_at ? when(j.next_at) : '-'}</td>
                      <td className="nowrap">
                        <button type="button" className="btn small-btn" disabled={active.some((r) => r.job_id === j.id)}
                          onClick={() => act(async () => { const r = await maintApi.runNow(j.id); setOpen(r.id); }, L('시작했습니다. 30초 안에 첫 VM이 돕니다.', 'Started. The first VM runs within 30 seconds.'))}>{L('지금 실행', 'Run now')}</button>
                        <button type="button" className="btn-ghost small-btn" onClick={() => setEditing(j)}>{L('편집', 'Edit')}</button>
                        <button type="button" className="btn-ghost small-btn danger"
                          onClick={() => { if (confirm(L(`'${j.name}'을(를) 지울까요? 기록은 남습니다.`, `Delete '${j.name}'? Its history stays.`))) void act(() => maintApi.remove(j.id)); }}>{L('삭제', 'Delete')}</button>
                      </td>
                    </tr>))}</tbody>
                </table></div>)}
            </section>

            {shown && <RunPanel key={shown} runId={shown} onStop={(id) => act(() => maintApi.stop(id), L('중지했습니다. 도는 검사도 멈춥니다(업데이트 설치는 끝까지).', 'Stopped. Running scans stop too (an update install finishes).'))} tick={d.runs} />}

            <section className="panel">
              <h2 className="section-title">{L('기록', 'History')}</h2>
              {d.runs.length === 0 ? <p className="muted small">{L('아직 실행한 적이 없습니다.', 'Nothing has run yet.')}</p> : (
                <div className="table-scroll"><table className="table compact-head">
                  <thead><tr><th>{L('시작', 'Started')}</th><th>{L('작업', 'Job')}</th><th>{L('상태', 'State')}</th>
                    <th>{L('완료', 'Done')}</th><th>{L('실패', 'Failed')}</th><th>{L('건너뜀', 'Skipped')}</th><th>{L('재시작 필요', 'Restart')}</th><th /></tr></thead>
                  <tbody>{d.runs.map((r) => (
                    <tr key={r.id} className={r.id === shown ? 'selected' : undefined}>
                      <td className="small">{when(r.started_at)}{r.trigger === 'manual' && <span className="muted"> · {L('수동', 'manual')}</span>}</td>
                      <td>{r.job_name}{!r.job_name.includes(kindText(L, r)) && <span className="muted small"> {kindText(L, r)}</span>}</td>
                      <td>{r.state === 'running' && r.stop ? <span className="chip chip-warn">{L('중지 중', 'Stopping')}</span> : <StateChip state={r.state === 'running' ? 'running' : 'done'} />}</td>
                      <td>{r.counts.done}</td>
                      <td className={r.counts.failed ? 'strong' : undefined}>{r.counts.failed}</td>
                      <td>{r.counts.skipped}</td>
                      <td>{r.counts.reboot}</td>
                      <td><button type="button" className="btn-ghost small-btn" onClick={() => setOpen(r.id)}>{L('VM별 보기', 'VMs')}</button></td>
                    </tr>))}</tbody>
                </table></div>)}
            </section>
            {editing && <JobDialog job={editing === 'new' ? null : editing} limits={d.limits}
              onClose={() => setEditing(null)} onDone={() => { setEditing(null); ov.reload(); }} />}
          </>
        );
      }}
    </LoadState>
  );
}

function RunPanel({ runId, onStop, tick }: { runId: string; onStop: (id: string) => void; tick: MaintRun[] }) {
  const { L, when } = useL();
  const det = useLoad(() => maintApi.run(runId), [runId]);
  useEffect(() => { det.reload(); }, [tick, det.reload]);   // follows the page's 5-second refresh
  return (
    <section className="panel">
      <LoadState value={det} retry={det.reload}>
        {({ run, items }) => (
          <>
            <div className="panel-head">
              <div style={{ flex: 1 }}>
                <h2 className="section-title">{run.job_name} {run.state === 'running' && run.stop ? <span className="chip chip-warn">{L('중지 중', 'Stopping')}</span> : <StateChip state={run.state === 'running' ? 'running' : 'done'} />}</h2>
                <p className="muted small" style={{ margin: 0 }}>
                  {when(run.started_at)} – {run.ended_at ? when(run.ended_at) : L(`${when(run.window_end)}까지`, `until ${when(run.window_end)}`)}
                  {' · '}{L(`동시 ${run.settings.max_total}대 · 노드당 ${run.settings.max_per_node}`, `${run.settings.max_total} at once · ${run.settings.max_per_node}/node`)}
                  {run.stop && run.state === 'running' ? L(' · 중지 중', ' · stopping') : ''}
                </p>
              </div>
              {run.state === 'running' && !run.stop && <div className="page-tools">
                <button type="button" className="btn small-btn danger" onClick={() => { if (confirm(L('중지할까요? 도는 검사도 멈춥니다. 설치 중인 업데이트는 끝까지 둡니다.', 'Stop? Running scans stop too; an update install is left to finish.'))) onStop(run.id); }}>{L('중지', 'Stop')}</button>
              </div>}
            </div>
            <SettingsStatus items={[
              { label: L('대기', 'Waiting'), value: String(run.counts.queued) },
              { label: L('실행 중', 'Running'), value: String(run.counts.running), tone: run.counts.running ? 'ok' : undefined },
              { label: L('완료', 'Done'), value: String(run.counts.done) },
              { label: L('실패', 'Failed'), value: String(run.counts.failed), tone: run.counts.failed ? 'warn' : undefined },
              { label: L('건너뜀', 'Skipped'), value: String(run.counts.skipped) },
            ]} />
            <div className="table-scroll"><table className="table compact-head">
              <thead><tr><th>#</th><th>VM</th><th>{L('노드', 'Node')}</th><th>{L('상태', 'State')}</th><th>{L('시작 · 끝', 'Start · end')}</th><th>{L('결과', 'Result')}</th><th>{L('재시작', 'Restart')}</th></tr></thead>
              <tbody>{items.map((i) => (
                <tr key={i.id}>
                  <td className="muted small">{i.seq + 1}</td>
                  <td>{i.name} <span className="muted small">{i.vmid}</span></td>
                  <td className="small">{i.node || '-'}</td>
                  <td><StateChip state={i.state} /></td>
                  <td className="small nowrap">{i.started_at ? when(i.started_at) : '-'}{i.ended_at ? ` – ${when(i.ended_at)}` : ''}</td>
                  <td className="small" title={(i.result?.titles ?? []).join('\n') || undefined}>{itemText(L, i)}</td>
                  <td className="small">{i.rebooted ? L('재시작함', 'Restarted') : i.code === 'RESTART_WAIT' ? <span className="chip chip-warn">{L('재시작 대기(연결 끊긴 사용자)', 'Waiting to restart (disconnected user)')}</span> : i.reboot_required ? <span className="chip chip-warn">{L('필요', 'Needed')}</span> : '-'}</td>
                </tr>))}</tbody>
            </table></div>
          </>
        )}
      </LoadState>
    </section>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

function JobDialog({ job, limits, onClose, onDone }: { job: MaintJob | null; limits: { max_total: number; max_per_node: number }; onClose: () => void; onDone: () => void }) {
  const { L, days } = useL();
  const pools = useLoad(adminApi.pools);
  const clusters = useLoad(adminApi.clusters);
  const [f, setF] = useState<MaintJobInput>(() => job ? { ...job } : {
    name: '', kind: 'scan', scan_type: 'quick', target_type: 'pools', targets: [], start_time: '02:00', end_time: '06:00',
    repeat: 'weekly', days: [5], run_date: today(), max_total: 2, max_per_node: 1, busy: 'defer', restart: 'idle', enabled: true });
  const set = <K extends keyof MaintJobInput>(k: K, v: MaintJobInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const cid = clusters.state === 'ok' ? clusters.data[0]?.id ?? '' : '';
  const guests = useLoad(() => (cid ? adminApi.guests(cid) : Promise.resolve([])), [cid]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vmTargets = f.target_type === 'vms' ? (f.targets as VmTarget[]) : [];
  const poolTargets = f.target_type === 'pools' ? (f.targets as string[]) : [];
  async function submit() {
    setBusy(true); setError(null);
    try {
      if (job) await maintApi.update(job.id, f); else await maintApi.create(f);
      onDone();
    } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  }
  const toggleVm = (vmid: number, name: string) => set('targets', vmTargets.some((t) => t.vmid === vmid)
    ? vmTargets.filter((t) => t.vmid !== vmid) : [...vmTargets, { cluster_id: cid, vmid, name }]);
  return (
    <Dialog open wide title={job ? L('예약 편집', 'Edit job') : L('예약 만들기', 'New job')} onClose={onClose} onSubmit={submit}
      submitLabel={L('저장', 'Save')} busy={busy || !f.name.trim() || f.targets.length === 0} error={error}>
      <div className="form-row-even form-row">
        <label><span>{L('이름', 'Name')}</span><input id="mj-name" value={f.name} maxLength={100} placeholder={L('예: 주간 업데이트', 'e.g. Weekly updates')} onChange={(e) => set('name', e.target.value)} /></label>
        <label><span>{L('작업', 'Task')}</span>
          <select id="mj-kind" value={f.kind === 'update' ? 'update' : `scan-${f.scan_type}`} onChange={(e) => {
            const v = e.target.value;
            setF((x) => ({ ...x, kind: v === 'update' ? 'update' : 'scan', scan_type: v === 'scan-full' ? 'full' : 'quick' }));
          }}>
            <option value="update">{L('Windows 업데이트', 'Windows Update')}</option>
            <option value="scan-quick">{L('바이러스 빠른 검사', 'Quick virus scan')}</option>
            <option value="scan-full">{L('바이러스 전체 검사', 'Full virus scan')}</option>
          </select></label>
      </div>

      <div className="segmented" role="tablist">
        <button type="button" role="tab" className={f.target_type === 'pools' ? 'on' : ''} aria-selected={f.target_type === 'pools'} onClick={() => setF((x) => ({ ...x, target_type: 'pools', targets: [] }))}>{L('풀 단위', 'By pool')}</button>
        <button type="button" role="tab" className={f.target_type === 'vms' ? 'on' : ''} aria-selected={f.target_type === 'vms'} onClick={() => setF((x) => ({ ...x, target_type: 'vms', targets: [] }))}>{L('VM 단위', 'By VM')}</button>
      </div>
      {f.target_type === 'pools' ? (
        <div className="check-row">
          {pools.state === 'ok' && pools.data.map((p) => (
            <label key={p.id} className="check"><input type="checkbox" checked={poolTargets.includes(p.id)}
              onChange={(e) => set('targets', e.target.checked ? [...poolTargets, p.id] : poolTargets.filter((x) => x !== p.id))} /><span>{p.name} <span className="muted small">{L(`${p.desktops}대`, `${p.desktops}`)}</span></span></label>))}
        </div>
      ) : (
        <div className="table-scroll" style={{ maxHeight: 220 }}><table className="table compact-head">
          <thead><tr><th style={{ width: 36 }} /><th>VM</th><th>{L('노드', 'Node')}</th><th>{L('상태', 'State')}</th></tr></thead>
          <tbody>{guests.state === 'ok' && guests.data.filter((g) => g.type === 'qemu').map((g) => (
            <tr key={g.vmid}>
              <td><input type="checkbox" aria-label={`${g.vmid}`} checked={vmTargets.some((t) => t.vmid === g.vmid)} onChange={() => toggleVm(g.vmid, g.name)} /></td>
              <td>{g.name} <span className="muted small">{g.vmid}</span></td><td className="small">{g.node}</td><td className="small">{g.status}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      {f.target_type === 'vms' && vmTargets.length > 0 && <p className="muted small">{L('순서: ', 'Order: ')}{vmTargets.map((t) => t.name ?? t.vmid).join(' → ')}</p>}

      <div className="form-row-three form-row">
        <label><span>{L('반복', 'Repeat')}</span>
          <select id="mj-repeat" value={f.repeat} onChange={(e) => set('repeat', e.target.value as MaintJobInput['repeat'])}>
            <option value="once">{L('한 번', 'Once')}</option><option value="daily">{L('매일', 'Daily')}</option><option value="weekly">{L('매주', 'Weekly')}</option>
          </select></label>
        <label><span>{L('시작 시각', 'Start')}</span><input id="mj-start" type="time" value={f.start_time} onChange={(e) => set('start_time', e.target.value)} /></label>
        <label><span>{L('끝나야 할 시각', 'Must end by')}</span><input id="mj-end" type="time" value={f.end_time} onChange={(e) => set('end_time', e.target.value)} /></label>
      </div>
      {f.repeat === 'once' && <label><span>{L('날짜', 'Date')}</span><input id="mj-date" type="date" value={f.run_date} onChange={(e) => set('run_date', e.target.value)} /></label>}
      {f.repeat === 'weekly' && <div className="check-row">{days.map((d, i) => (
        <label key={d} className="check"><input type="checkbox" checked={f.days.includes(i)}
          onChange={(e) => set('days', e.target.checked ? [...f.days, i].sort() : f.days.filter((x) => x !== i))} /><span>{d}</span></label>))}</div>}

      <div className="form-row-even form-row">
        <label><span>{L('동시 실행 (전체)', 'At once (total)')}</span><input id="mj-total" type="number" min={1} max={limits.max_total} value={f.max_total} onChange={(e) => set('max_total', Math.max(1, Number(e.target.value) || 1))} /></label>
        <label><span>{L('동시 실행 (노드당)', 'At once (per node)')}</span><input id="mj-node" type="number" min={1} max={limits.max_per_node} value={f.max_per_node} onChange={(e) => set('max_per_node', Math.max(1, Number(e.target.value) || 1))} /></label>
      </div>
      <div className="form-row-even form-row">
        <label><span>{L('사용 중인 데스크톱', 'Desktop in use')}</span>
          <select id="mj-busy" value={f.busy} onChange={(e) => set('busy', e.target.value as MaintJobInput['busy'])}>
            <option value="defer">{L('미루기', 'Put off')}</option><option value="skip">{L('건너뛰기', 'Skip')}</option>
          </select></label>
        <label><span>{L('재시작', 'Restart')}</span>
          <select id="mj-restart" value={f.restart} onChange={(e) => set('restart', e.target.value as MaintJobInput['restart'])}>
            <option value="idle">{L('사용자 없을 때', 'When nobody is on it')}</option><option value="never">{L('안 함', 'Never')}</option><option value="now">{L('바로 (1분 뒤)', 'At once (in 1 min)')}</option>
          </select></label>
      </div>
      <label className="check"><input type="checkbox" checked={f.enabled} onChange={(e) => set('enabled', e.target.checked)} />{L('예약 켜기', 'Enabled')}</label>
    </Dialog>
  );
}
