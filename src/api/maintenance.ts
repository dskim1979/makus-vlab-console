// 데스크톱 > 유지 관리 작업: Windows Update and Defender scans on Windows desktops at set times, a few
// at a time (engine: makus-vlab pegaprox/api/vlab_maint.py).

import { ApiError, isMock, request } from './client';

export type MaintKind = 'update' | 'scan';
export type ScanType = 'quick' | 'full';
export type Repeat = 'once' | 'daily' | 'weekly';
export type BusyRule = 'skip' | 'defer';
export type RestartRule = 'never' | 'idle' | 'now';
export type VmTarget = { cluster_id: string; vmid: number; name?: string };

export type MaintJobInput = {
  name: string;
  kind: MaintKind;
  scan_type: ScanType;
  target_type: 'pools' | 'vms';
  targets: string[] | VmTarget[];
  start_time: string;   // HH:MM, server local time
  end_time: string;
  repeat: Repeat;
  days: number[];       // weekly: 0 Mon .. 6 Sun
  run_date: string;     // once: YYYY-MM-DD
  max_total: number;
  max_per_node: number;
  busy: BusyRule;
  restart: RestartRule;
  enabled: boolean;
};

export type MaintJob = MaintJobInput & { id: string; created_by: string; created_at: string; next_at: string; last_key: string };

export type ItemState = 'queued' | 'running' | 'done' | 'failed' | 'skipped';
export type RunCounts = Record<ItemState, number> & { reboot: number };

export type MaintRun = {
  id: string; job_id: string; job_name: string; kind: MaintKind; scan_type: ScanType;
  trigger: 'schedule' | 'manual'; started_by: string; started_at: string; ended_at: string; window_end: string;
  state: 'running' | 'done'; stop: boolean; counts: RunCounts;
  settings: { max_total: number; max_per_node: number; busy: BusyRule; restart: RestartRule };
};

export type MaintItem = {
  id: string; seq: number; cluster_id: string; vmid: number; node: string; desktop_id: string; name: string;
  state: ItemState; code: string; detail: string; deferrals: number; busy_since: string; started_at: string; ended_at: string;
  reboot_required: boolean; rebooted: boolean;
  result: { found?: number; installed?: number; titles?: string[]; threats?: number; threat_names?: string[]; signature?: string; method?: string; error?: string };
};

export type MaintOverview = { jobs: MaintJob[]; runs: MaintRun[]; limits: { max_total: number; max_per_node: number; max_vms: number }; server_time: string;
  /** the server's zone, 'KST +09:00' - job times are in it (older engines leave it out) */
  server_zone?: string };

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { status, data } = await request<T & { error?: string }>(method, path, body);
  if (status < 200 || status >= 300) {
    const d = data as { error?: string } | null;
    throw new ApiError(status, d && typeof d.error === 'string' ? d.error : `HTTP ${status}`, d);
  }
  return data;
}

const B = '/api/vlab/admin/maintenance';
const real = {
  overview: () => call<MaintOverview>('GET', B),
  create: async (j: MaintJobInput) => (await call<{ job: MaintJob }>('POST', `${B}/jobs`, j)).job,
  update: async (id: string, j: Partial<MaintJobInput>) => (await call<{ job: MaintJob }>('PUT', `${B}/jobs/${encodeURIComponent(id)}`, j)).job,
  remove: async (id: string) => { await call('DELETE', `${B}/jobs/${encodeURIComponent(id)}`); },
  runNow: async (id: string) => (await call<{ run: MaintRun }>('POST', `${B}/jobs/${encodeURIComponent(id)}/run`)).run,
  run: (id: string) => call<{ run: MaintRun; items: MaintItem[] }>('GET', `${B}/runs/${encodeURIComponent(id)}`),
  stop: async (id: string) => (await call<{ run: MaintRun }>('POST', `${B}/runs/${encodeURIComponent(id)}/stop`)).run,
};

// --- mock: a nightly update job and a weekly scan; a scan run moves on each time it is read ---------

const delay = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 150));
const iso = (d: Date) => d.toISOString();
const ago = (min: number) => iso(new Date(Date.now() - min * 60000));
const VMS = Array.from({ length: 6 }, (_, i) => ({ cluster_id: 'lab-cluster', vmid: 300 + i, name: `lab-win11-${String(i + 1).padStart(2, '0')}`, node: i < 3 ? 'pve1' : 'pve2' }));
let seq = 10;

const jobs: MaintJob[] = [
  { id: 'mjob_1', name: '야간 Windows 업데이트', kind: 'update', scan_type: 'quick', target_type: 'pools', targets: ['pool_1'],
    start_time: '02:00', end_time: '06:00', repeat: 'weekly', days: [2, 5], run_date: '', max_total: 3, max_per_node: 1,
    busy: 'defer', restart: 'idle', enabled: true, created_by: 'admin', created_at: ago(60 * 24 * 7), next_at: '', last_key: '' },
  { id: 'mjob_2', name: '빠른 검사', kind: 'scan', scan_type: 'quick', target_type: 'vms',
    targets: VMS.slice(0, 4).map(({ cluster_id, vmid, name }) => ({ cluster_id, vmid, name })),
    start_time: '12:30', end_time: '13:30', repeat: 'daily', days: [], run_date: '', max_total: 2, max_per_node: 1,
    busy: 'skip', restart: 'never', enabled: true, created_by: 'admin', created_at: ago(60 * 24 * 2), next_at: '', last_key: '' },
];

type MockRun = MaintRun & { items: MaintItem[]; ticks: number };
const item = (run: string, i: number, v: typeof VMS[number], over: Partial<MaintItem>): MaintItem => ({
  id: `mitem_${run}_${i}`, seq: i, cluster_id: v.cluster_id, vmid: v.vmid, node: v.node, desktop_id: `desk_${v.vmid}`, name: v.name,
  state: 'queued', code: '', detail: '', deferrals: 0, busy_since: '', started_at: '', ended_at: '', reboot_required: false, rebooted: false, result: {}, ...over });

const runs: MockRun[] = [
  { id: 'mrun_old', job_id: 'mjob_1', job_name: '야간 Windows 업데이트', kind: 'update', scan_type: 'quick', trigger: 'schedule',
    started_by: 'system', started_at: ago(60 * 30), ended_at: ago(60 * 27), window_end: ago(60 * 26), state: 'done', stop: false, ticks: 0,
    settings: { max_total: 3, max_per_node: 1, busy: 'defer', restart: 'idle' }, counts: { queued: 0, running: 0, done: 0, failed: 0, skipped: 0, reboot: 0 },
    items: VMS.map((v, i) => item('old', i, v, i === 4
      ? { state: 'failed', code: 'FAILED', detail: '0x80240438 (update server unreachable)', started_at: ago(60 * 28), ended_at: ago(60 * 28 - 4), result: { error: '0x80240438' } }
      : i === 2 ? { state: 'skipped', code: 'NOT_RUNNING', detail: 'VM is not running', ended_at: ago(60 * 30) }
      : i === 5 ? { state: 'skipped', code: 'BUSY', detail: 'signed in: bob until the end of the window', busy_since: ago(60 * 30), ended_at: ago(60 * 26) }
        : { state: 'done', code: 'OK', detail: `${2 + (i % 2)}/${2 + (i % 2)} installed`, started_at: ago(60 * 30 - i * 20), ended_at: ago(60 * 30 - i * 20 - 18),
          reboot_required: true, rebooted: true, result: { found: 2 + (i % 2), installed: 2 + (i % 2), method: 'com', titles: ['2026-11 Windows 11 누적 업데이트 (KB5046633)', 'Microsoft Defender 보안 인텔리전스 업데이트'] } })) },
  { id: 'mrun_now', job_id: 'mjob_2', job_name: '빠른 검사', kind: 'scan', scan_type: 'quick', trigger: 'manual', started_by: 'admin',
    started_at: ago(6), ended_at: '', window_end: iso(new Date(Date.now() + 54 * 60000)), state: 'running', stop: false, ticks: 0,
    settings: { max_total: 2, max_per_node: 1, busy: 'skip', restart: 'never' }, counts: { queued: 0, running: 0, done: 0, failed: 0, skipped: 0, reboot: 0 },
    items: VMS.slice(0, 4).map((v, i) => item('now', i, v, i === 0
      ? { state: 'done', code: 'OK', detail: 'threats 0', started_at: ago(6), ended_at: ago(3), result: { threats: 0, signature: '1.421.1234.0' } }
      : i === 3 ? { state: 'running', started_at: ago(3) } : {})) },
];

function counts(r: MockRun): RunCounts {
  const c: RunCounts = { queued: 0, running: 0, done: 0, failed: 0, skipped: 0, reboot: 0 };
  for (const i of r.items) { c[i.state] += 1; if (i.reboot_required) c.reboot += 1; }
  return c;
}

/** The running mock run takes a step: a running VM finishes, the next queued one starts (one per node). */
function step(r: MockRun) {
  if (r.state !== 'running') return;
  r.ticks += 1;
  if (r.ticks % 2 && !r.stop) return;
  const running = r.items.find((i) => i.state === 'running');
  if (running) {
    Object.assign(running, running.vmid === 302
      ? { state: 'done', code: 'OK', detail: 'threats 1', ended_at: iso(new Date()), result: { threats: 1, threat_names: ['Trojan:Win32/Wacatac.B!ml'], signature: '1.421.1234.0' } }
      : { state: 'done', code: 'OK', detail: 'threats 0', ended_at: iso(new Date()), result: { threats: 0, signature: '1.421.1234.0' } });
  }
  const next = r.items.find((i) => i.state === 'queued');
  if (r.stop) {
    for (const i of r.items) {
      if (i.state === 'queued' || (i.state === 'running' && r.kind === 'scan')) Object.assign(i, { state: 'skipped', code: 'STOPPED', detail: 'stopped by an admin', ended_at: iso(new Date()) });
    }
  } else if (next) {
    Object.assign(next, { state: 'running', started_at: iso(new Date()) });
  }
  if (!r.items.some((i) => i.state === 'queued' || i.state === 'running')) Object.assign(r, { state: 'done', ended_at: iso(new Date()) });
}

const pad = (n: number) => String(n).padStart(2, '0');
function nextAt(j: MaintJob): string {
  if (!j.enabled) return '';
  const now = new Date();
  for (let d = 0; d < 8; d += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    const ymd = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
    const ok = j.repeat === 'daily' || (j.repeat === 'weekly' && j.days.includes((day.getDay() + 6) % 7)) || (j.repeat === 'once' && j.run_date === ymd);
    const [h, m] = j.start_time.split(':').map(Number);
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
    if (ok && at > now) return `${ymd}T${j.start_time}`;
  }
  return '';
}

const runView = (r: MockRun): MaintRun => { const { items: _i, ticks: _t, ...rest } = r; return { ...rest, counts: counts(r) }; };

function check(j: Partial<MaintJobInput>) {
  if (!j.name?.trim()) throw new ApiError(400, 'name is required (up to 100 characters)');
  if (!j.targets?.length) throw new ApiError(400, 'targets: at least one pool or VM');
  if (j.start_time === j.end_time) throw new ApiError(400, 'end_time must differ from start_time');
  if (j.repeat === 'weekly' && !j.days?.length) throw new ApiError(400, 'days: weekdays 0 (Mon) .. 6 (Sun)');
  if (j.repeat === 'once' && !j.run_date) throw new ApiError(400, 'run_date: YYYY-MM-DD');
}

const mock: typeof real = {
  overview: () => {
    runs.forEach(step);
    return delay({ jobs: jobs.map((j) => ({ ...j, next_at: nextAt(j) })),
      runs: [...runs].sort((a, b) => b.started_at.localeCompare(a.started_at)).map(runView),
      limits: { max_total: 50, max_per_node: 20, max_vms: 500 }, server_time: iso(new Date()).slice(0, 16) });
  },
  create: async (j) => {
    check(j);
    const job: MaintJob = { ...j, id: `mjob_${seq += 1}`, created_by: 'admin', created_at: iso(new Date()), next_at: '', last_key: '' };
    jobs.push(job);
    return delay({ ...job, next_at: nextAt(job) });
  },
  update: async (id, j) => {
    const job = jobs.find((x) => x.id === id);
    if (!job) throw new ApiError(404, 'Job not found');
    check({ ...job, ...j });
    Object.assign(job, j);
    return delay({ ...job, next_at: nextAt(job) });
  },
  remove: async (id) => {
    const i = jobs.findIndex((x) => x.id === id);
    if (i < 0) throw new ApiError(404, 'Job not found');
    jobs.splice(i, 1);
    await delay(null);
  },
  runNow: async (id) => {
    const job = jobs.find((x) => x.id === id);
    if (!job) throw new ApiError(404, 'Job not found');
    if (runs.some((r) => r.job_id === id && r.state === 'running')) throw new ApiError(409, 'This job is running now');
    const rid = `mrun_${seq += 1}`;
    const targets = job.target_type === 'vms' ? (job.targets as VmTarget[]).map((t) => VMS.find((v) => v.vmid === t.vmid) ?? { ...t, name: t.name ?? `VM ${t.vmid}`, node: 'pve1' }) : VMS;
    const r: MockRun = { id: rid, job_id: id, job_name: job.name, kind: job.kind, scan_type: job.scan_type, trigger: 'manual', started_by: 'admin',
      started_at: iso(new Date()), ended_at: '', window_end: iso(new Date(Date.now() + 3600000)), state: 'running', stop: false, ticks: 0,
      settings: { max_total: job.max_total, max_per_node: job.max_per_node, busy: job.busy, restart: job.restart }, counts: counts({ items: [] } as unknown as MockRun),
      items: targets.map((v, i) => item(rid, i, v as typeof VMS[number], i === 0 ? { state: 'running', started_at: iso(new Date()) } : {})) };
    runs.push(r);
    return delay(runView(r));
  },
  run: async (id) => {
    const r = runs.find((x) => x.id === id);
    if (!r) throw new ApiError(404, 'Run not found');
    return delay({ run: runView(r), items: r.items });
  },
  stop: async (id) => {
    const r = runs.find((x) => x.id === id);
    if (!r) throw new ApiError(404, 'Run not found');
    if (r.state !== 'running') throw new ApiError(409, 'This run has ended');
    r.stop = true;
    return delay(runView(r));
  },
};

export const maintApi = isMock ? mock : real;
