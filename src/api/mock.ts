// Fake engine for `npm run dev:mock`: lets the screens run without vlab-engine.
import { forProfile, officeDemo } from './mockProfile';
import { ApiError, type Api } from './client';
import type { AuthStatus, Branding, Desktop, Lease, Notice, User, KioskInfo } from './types';
import { mockDeskWork, mockLeaseExtras } from './mockWork';
import { SHARED_SCREEN_TYPES, type PoolType } from './types';

// Kept in sessionStorage so a page reload stays signed in, like the real session cookie.
const KEY = 'vlab.mock.user';
function load(): User | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; }
}
function save(u: User | null) {
  try { u ? sessionStorage.setItem(KEY, JSON.stringify(u)) : sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
let current: User | null = load();
// ?fresh on the URL plays a first start: no administrator yet, the setup form shows
const params = new URLSearchParams(location.search);
let initialized = !params.has('fresh');
// ?as=<user>[&name=<display name>] signs straight in (demos and README screenshots; mock only)
if (params.get('as')) {
  const as = params.get('as')!;
  current = { username: as, role: as === 'admin' ? 'admin' : 'user', display_name: params.get('name') || as, auth_source: 'local' };
  save(current);
}
let setupAdmin = '';
// accounts that must pick a new password at the next sign-in (사용자 목록, api/users.ts); 'newbie' to try it
export const mockMustChange = new Set<string>(['newbie']);
export const mockWhoAmI = () => current?.username ?? '';

const researchDesktops: Desktop[] = [
  { id: 'd1', name: 'vivado-build-01', pool: 'FPGA 빌드 팜', state: 'ready', os: 'Rocky Linux 9', spec: { cpu: 16, memory_gb: 64 }, protocols: ['spice', 'vnc'], resources: [{ kind: 'card', name: 'Alveo U250 #2' }], pool_type: 'buildfarm', last_connected: new Date(Date.now() - 3 * 864e5).toISOString(),
    policy: { clipboard: 'both', allow_power: true, start_on_connect: true, screen_thumbnail: true },   // the build farm turned it on
    storage: { kind: 'nfs', data_on_nas_only: false, ok: true, code: 'OK', warnings: [], folders: {
      home: { linux: '/nas/home/alice', windows: null, nas: 'nas01.lab.local:/export/eda/home/alice', folder: 'home/alice', quota_gb: 0 },
      scratch: { linux: '/nas/scratch/alice', windows: null, nas: 'nas01.lab.local:/export/eda/scratch/alice', folder: 'scratch/alice', quota_gb: 500, retention_days: 14 } } } },
  { id: 'd2', name: 'board-lab-zcu102', pool: '보드 LAB', state: 'in_use', os: 'Ubuntu 22.04', spec: { cpu: 8, memory_gb: 32 }, protocols: ['spice', 'vnc'], resources: [{ kind: 'usb', name: 'JTAG ZCU102 #1' }], pool_type: 'dedicated', last_connected: new Date(Date.now() - 2 * 36e5).toISOString(),
    storage: { kind: 'nfs', data_on_nas_only: false, ok: false, code: 'FOLDER_DENIED', warnings: [], folders: {
      home: { linux: '/nas/home/alice', windows: null, nas: 'nas01.lab.local:/export/board-lab/home/alice', folder: 'home/alice', quota_gb: 0 } } } },
  { id: 'd4', name: 'ai-ws-03', pool: 'AI 연구실', state: 'ready', os: 'Windows 11', spec: { cpu: 8, memory_gb: 32 }, protocols: ['spice', 'vnc', 'rdp'], gpu: { mode: 'vgpu', label: 'A16-4Q' }, pool_type: 'dedicated', policy: { clipboard: 'both', allow_power: true, start_on_connect: true, desktop_files: 'both' }, last_connected: new Date(Date.now() - 26 * 36e5).toISOString() },
  { id: 'd3', name: 'lab-win11-07', pool: '공용 LAB A', state: 'stopped', os: 'Windows 11', spec: { cpu: 4, memory_gb: 8 }, protocols: ['vnc', 'spice'], pool_type: 'reset', last_connected: null, policy: { clipboard: 'to_desktop', allow_power: false, start_on_connect: true },
    storage: { kind: 'smb', data_on_nas_only: true, ok: null, code: '', warnings: [], folders: {
      home: { linux: '/nas/home/alice', windows: 'H:\\', nas: '\\\\nas01.lab.local\\lab\\home\\alice', folder: 'home/alice', quota_gb: 20 } } } },
];

// the general office VDI demo (the demo build's default): a Windows 11 office desktop first, a
// department's, a shared one that resets, then a developer's Ubuntu
const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
const officeSmb = (user: string, resets = false) => ({ kind: 'smb' as const, data_on_nas_only: resets, ok: true, code: 'OK', warnings: [], folders: {
  home: { linux: `/nas/home/${user}`, windows: 'H:\\', nas: `\\\\fs01.corp.local\\home\\${user}`, folder: `home/${user}`, quota_gb: 50 } } });
const officeDesktops: Desktop[] = [
  { id: 'd4', name: 'office-win11-03', pool: 'Windows 11 사무용', state: 'ready', os: 'Windows 11', spec: { cpu: 4, memory_gb: 16 }, protocols: ['rdp', 'spice', 'vnc'], pool_type: 'dedicated',
    policy: { clipboard: 'both', allow_power: true, start_on_connect: true, desktop_files: 'both', screen_thumbnail: true }, last_connected: ago(18), storage: officeSmb('alice') },
  { id: 'd2', name: 'office-win11-12', pool: '영업팀', state: 'in_use', os: 'Windows 11', spec: { cpu: 4, memory_gb: 8 }, protocols: ['rdp', 'spice', 'vnc'], pool_type: 'dedicated',
    policy: { clipboard: 'both', allow_power: true, start_on_connect: true }, last_connected: ago(2), storage: officeSmb('alice') },
  { id: 'd3', name: 'shared-win11-07', pool: '공용 데스크톱', state: 'stopped', os: 'Windows 11', spec: { cpu: 4, memory_gb: 8 }, protocols: ['rdp', 'spice', 'vnc'], pool_type: 'reset', last_connected: null,
    policy: { clipboard: 'to_desktop', allow_power: false, start_on_connect: true }, storage: { ...officeSmb('alice', true), ok: null, code: '' } },
  { id: 'd1', name: 'dev-ubuntu-01', pool: '개발팀', state: 'ready', os: 'Ubuntu 22.04', spec: { cpu: 8, memory_gb: 16 }, protocols: ['spice', 'vnc', 'rdp'], pool_type: 'dedicated',
    policy: { clipboard: 'both', allow_power: true, start_on_connect: true, screen_thumbnail: true }, last_connected: ago(72) },
];
const desktops: Desktop[] = officeDemo() ? officeDesktops : researchDesktops;

// A sample "screen" for the card (the engine sends a PNG of the VM's console). A Windows
// desktop shows its lock screen, as one used over RDP does on the real console.
function mockScreen(d: Desktop): string {
  const time = new Date().toTimeString().slice(0, 5);
  if (/win/i.test(d.os ?? '')) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="#0f3d6e"/><stop offset=".6" stop-color="#1f6fb2"/><stop offset="1" stop-color="#7cc4e8"/></linearGradient></defs>
<rect width="480" height="270" fill="url(#g)"/><path d="M0 210 C120 170 260 240 480 190 V270 H0Z" fill="#0b2a4a" opacity=".55"/>
<text x="240" y="118" font-family="Segoe UI, sans-serif" font-size="58" font-weight="300" fill="#fff" text-anchor="middle">${time}</text>
<text x="240" y="146" font-family="Segoe UI, sans-serif" font-size="14" fill="#e6f0ff" text-anchor="middle">${d.name}</text></svg>`;
  }
  const lines = officeDemo()
    ? ['$ cd ~/work/intranet', '$ git pull', 'Already up to date.', '$ npm run build', '✓ built in 4.21s', '$ _']
    : ['$ source /tools/Xilinx/Vivado/2024.2/settings64.sh', '$ vivado -mode batch -source build.tcl',
      'INFO: [Synth 8-7079] Multithreading enabled', 'INFO: [Place 30-611] Placer completed', 'Phase 4 Router  | Checksum: 7f3a91c2', '$ _'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270"><rect width="480" height="270" fill="#2c3e50"/>
<rect width="480" height="18" fill="#1b2631"/><text x="10" y="13" font-family="sans-serif" font-size="10" fill="#cfd8e3">Activities</text>
<text x="470" y="13" font-family="sans-serif" font-size="10" fill="#cfd8e3" text-anchor="end">${time}</text>
<rect x="40" y="40" width="400" height="200" rx="6" fill="#111820"/><rect x="40" y="40" width="400" height="20" rx="6" fill="#3a4654"/>
<text x="240" y="54" font-family="sans-serif" font-size="10" fill="#e8edf2" text-anchor="middle">${d.name} — Terminal</text>
${lines.map((l, i) => `<text x="52" y="${84 + i * 22}" font-family="monospace" font-size="11" fill="${l.startsWith('$') ? '#8fe388' : '#c9d4df'}">${l}</text>`).join('')}</svg>`;
}

const leases: Lease[] = [
  { id: 'l1', kind: 'card', name: 'Alveo U250 #2', ends_at: '2026-10-31T18:00:00+09:00' },
  { id: 'l2', kind: 'usb', name: 'JTAG ZCU102 #1', ends_at: '2026-10-20T18:00:00+09:00' },
];

const delay = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(forProfile(v)), 150));

// the white label, shared with the admin mock (운영 > 화이트라벨)
export const mockBranding: Branding = {
  enabled: false, appName: 'MOAVI Desk', browserTitle: '', logoUrl: '', loginLogoUrl: '', faviconUrl: '',
  primaryColor: '', footerText: '', loginTagline: '', docsUrl: '', supportUrl: '', hideVersion: false,
};

// notices, shared with the admin mock (플랫폼 설정 > 공지): one running for everyone, one for
// administrators, one that starts tomorrow
const inHours = (h: number) => new Date(Date.now() + h * 36e5).toISOString().slice(0, 19) + 'Z';
export const mockNotices: Notice[] = [
  { id: 'a1b2c3d4e5f60718', text: '이번 주 토요일 02:00~06:00 정기 점검으로 데스크톱 접속이 중단됩니다. 작업 중인 파일을 미리 저장하세요.',
    severity: 'warning', audience: 'all', starts_at: null, expires_at: inHours(72), rev: 1, state: 'running',
    created_at: inHours(-2), created_by: 'admin', updated_at: inHours(-2), updated_by: 'admin' },
  { id: '0f1e2d3c4b5a6978', text: '새 골든 이미지(Windows 11 24H2) 배포가 끝났습니다. 강의실 풀은 다음 수업부터 적용됩니다.',
    severity: 'info', audience: 'admins', starts_at: null, expires_at: null, rev: 1, state: 'running',
    created_at: inHours(-30), created_by: 'admin', updated_at: inHours(-30), updated_by: 'admin' },
  { id: '9988776655443322', text: '다음 주부터 외부망 접속은 RDP 게이트웨이로만 됩니다.',
    severity: 'info', audience: 'all', starts_at: inHours(24), expires_at: inHours(24 * 8), rev: 1, state: 'scheduled',
    created_at: inHours(-1), created_by: 'admin', updated_at: inHours(-1), updated_by: 'admin' },
];

export function noticeState(n: Pick<Notice, 'starts_at' | 'expires_at'>, now = Date.now()): Notice['state'] {
  if (n.expires_at && new Date(n.expires_at).getTime() <= now) return 'ended';
  if (n.starts_at && new Date(n.starts_at).getTime() > now) return 'scheduled';
  return 'running';
}

// the kiosk in mock mode: room 교육장 A, a session running now
function mockKioskInfo(): KioskInfo {
  const now = new Date();
  const p2 = (n: number) => String(n).padStart(2, '0');
  // local wall-clock text, as the engine sends it
  const at = (h: number, m = 0) => { const x = new Date(now); x.setHours(h, m, 0, 0); return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}T${p2(x.getHours())}:${p2(x.getMinutes())}`; };
  const h = now.getHours();
  return {
    terminal: { id: 'term_a4', name: 'A-PC-04' }, lab: { id: 'lab_a', name: '교육장 A', location: '본관 3층 301호' },
    current: { schedule_id: 'sch_1', pool_id: 'pool_c', pool: '교육장 A 수업용', title: '파이썬 데이터 분석', start: at(h), end: at(h + 2), preparing: false },
    next: { schedule_id: 'sch_2', pool_id: 'pool_c', pool: '교육장 A 수업용', title: 'FPGA 설계 기초', start: at(h + 3), end: at(h + 5) },
    now: at(now.getHours(), now.getMinutes()),
  };
}

export const mockApi: Api = {
  async branding() { return delay({ ...mockBranding }); },
  async authStatus(): Promise<AuthStatus> {
    return delay(current ? { authenticated: true, user: current } : { authenticated: false, initialized, ldap_enabled: initialized, oidc_enabled: false });
  },
  async login(username, password, opts = {}) {
    if (!username || !password) return delay({ kind: 'error' as const, reason: 'invalid' as const });
    if (username === 'otp' && !opts.totp) return delay({ kind: 'second_factor' as const, methods: ['totp'] });
    current = { username, role: username === 'admin' || username === setupAdmin ? 'admin' : 'user', display_name: username, auth_source: 'local' };
    save(current);
    return delay({ kind: 'ok' as const, user: current, mustChange: mockMustChange.has(username) });
  },
  async setup(u) {
    if (initialized) throw new ApiError(409, 'Already initialised');
    if (u.password.length < 8) throw new ApiError(400, 'Password must be at least 8 characters');
    initialized = true;
    setupAdmin = u.username;
    await delay(undefined);
  },
  async logout() { current = null; save(null); },
  async myDesktops() {
    return delay(desktops.map((d) => ({ ...d, work: mockDeskWork(d.id, d.name),
      signed_in: d.state === 'in_use' ? [{ user: 'alice', domain: 'MOAVI', login_time: Math.floor(Date.now() / 1000) - 1260 }] : [] })));
  },
  async clientConfig() {
    return delay({ latest_version: '0.9.0', min_version: '', download_url: '', protocol: 'auto', support_url: 'https://support.makussystems.co.kr/' });
  },
  async myLeases() { return delay(leases.map((l) => ({ ...l, ...mockLeaseExtras(l.id === 'l1' ? 'lease_portal' : l.id, l.kind === 'card' ? 'vivado-build-01' : null) }))); },
  async notices() {
    const admin = current?.role === 'admin';
    const order = { critical: 0, warning: 1, info: 2 };
    return delay(mockNotices.filter((n) => noticeState(n) === 'running' && (n.audience === 'all' || admin))
      .sort((a, b) => order[a.severity] - order[b.severity])
      .map((n) => ({ id: n.id, text: n.text, severity: n.severity, rev: n.rev, expires_at: n.expires_at })));
  },
  async kiosk(key) {
    if (!key.startsWith('mdt_')) throw new ApiError(401, 'BAD_KEY');
    return delay(mockKioskInfo());
  },
  async kioskStart(key) {
    if (!key.startsWith('mdt_')) throw new ApiError(401, 'BAD_KEY');
    if (!current) throw new ApiError(401, 'Sign in first');
    let d = desktops.find((x) => x.id === 'k1');
    if (!d) {
      d = { id: 'k1', name: 'class-win11-04', pool: '교육장 A 수업용', state: 'ready', os: 'Windows 11', spec: { cpu: 4, memory_gb: 8 },
        protocols: ['vnc', 'spice'], pool_type: 'classroom', last_connected: null };
      desktops.push(d);
    }
    return delay({ ...mockKioskInfo(), desktop: { id: d.id, name: d.name } });
  },

  async connect(desktopId, protocol) {
    const d = desktops.find((x) => x.id === desktopId);
    if (!d) throw new ApiError(404, 'Desktop not found');
    if (d.state === 'stopped') {
      if (d.policy?.start_on_connect === false) throw new ApiError(409, 'VM_STOPPED');
      setTimeout(() => { d.state = 'ready'; }, 2500);   // the mock desktop comes up
      throw new ApiError(409, 'STARTING');
    }
    if (protocol === 'rdp') {
      // localStorage vlab.mock.rdpgw = '1': the pool is on the devices route (보안 게이트웨이 · 장치 연결)
      let devices = false;
      try { devices = localStorage.getItem('vlab.mock.rdpgw') === '1'; } catch { /* per browser */ }
      if (devices) {
        return delay({ type: 'rdp' as const, via: 'rdpgw' as const, cert_url: '/moavi-gateway.crt', filename: `${d.name}.rdp`, session_id: 'mock-sess',
          rdp: 'full address:s:10.20.3.41:3389\r\nusername:s:alice\r\ngatewayhostname:s:vlab.lab.example:443\r\ngatewayaccesstoken:s:MOCK\r\n' });
      }
      return delay({ type: 'rdp' as const, filename: `${d.name}.rdp`, session_id: 'mock-sess', rdp: 'full address:s:10.20.3.41:3389\r\nusername:s:alice\r\n' });
    }
    if (protocol === 'spice') {
      return delay({ type: 'spice' as const, filename: `${d.name}.vv`, session_id: 'mock-sess',
        vv: '[virt-viewer]\ntype=spice\nhost=mock.invalid\npassword=mock\nproxy=http://mock.invalid:3128\n' });
    }
    // nothing answers this websocket in mock mode: the console shows "disconnected"
    const st = d.storage;
    const storage = st ? { ok: st.ok, code: st.code, path: st.folders.home?.linux ?? '', os: 'linux', at: new Date().toISOString(), changed: false,
      warnings: st.warnings, usage: {}, detail: st.ok === false ? 'home/alice: alice may not make it (the top folder needs mode 1777)' : '' } : undefined;
    return delay({ type: 'vnc' as const, ws_path: '/api/mock/vncwebsocket', password: 'mock', session_id: 'mock-sess', clipboard: d.policy?.clipboard ?? 'both', storage });
  },
  async screenshot(desktopId) {
    const d = desktops.find((x) => x.id === desktopId);
    const allowed = d?.policy?.screen_thumbnail ?? !(d?.pool_type && SHARED_SCREEN_TYPES.includes(d.pool_type as PoolType));
    if (!d || (d.state !== 'ready' && d.state !== 'in_use') || !allowed) return delay(null);
    if (d.id === 'd1') return delay('off' as const);   // a build server whose display went to sleep
    return delay(new Blob([mockScreen(d)], { type: 'image/svg+xml' }));
  },
  async endSession() { /* nothing to close */ },
  async power(desktopId, action) {
    const d = desktops.find((x) => x.id === desktopId);
    if (!d) throw new ApiError(404, 'Desktop not found');
    d.state = action === 'start' || action === 'reboot' ? 'ready' : 'stopped';
    await delay(undefined);
  },
};
