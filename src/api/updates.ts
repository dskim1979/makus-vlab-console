// 릴리스 · 업데이트: the newest engine, console and MOAVI Desk client (read from GitHub once a day,
// or typed in), what the users' clients run, and the portal's client notice
// (engine: makus-vlab pegaprox/api/vlab_updates.py).

import { ApiError, isMock, request } from './client';

export type Slot = 'windows' | 'windows-exe' | 'macos-arm64' | 'macos-x64' | 'android';
export const SLOTS: Slot[] = ['windows', 'windows-exe', 'macos-arm64', 'macos-x64', 'android'];
export type Download = { name: string; url: string; size: number };
export type Release = {
  version: string; tag?: string; title: string; notes: string; url: string; published_at: string;
  downloads: Partial<Record<Slot, Download>>; source?: 'github' | 'manual' | 'settings';
};
export type UpdateSettings = {
  auto_check: boolean;
  client_source: 'github' | 'manual';
  client_pin: string;
  manual: { version: string; notes: string; published_at: string; downloads: Record<Slot, string> };
};
export type DistRow = { os: string; version: string; users: number; last_seen: string; state: 'current' | 'update' | 'old' };
export type UpdatesOverview = {
  server: { current_version: string; current_build: string; latest: Release | null; update_available: boolean; install_method: string };
  console: { latest: Release | null };
  client: { latest: Release | null; min_version: string; github: Release | null };
  settings: UpdateSettings;
  repos: { server: string; console: string; client: string };
  checked_at: string;
  errors: Partial<Record<'server' | 'console' | 'client', string>>;
  air_gap: boolean;
  distribution: DistRow[];
  users: { total: number; outdated: number; below_min: number };
  seen_days: number;
};
export type SettingsInput = Partial<Omit<UpdateSettings, 'manual'>> & { manual?: Partial<UpdateSettings['manual']>; min_version?: string };

export type MyClient = {
  os: string; latest_version: string; min_version: string; version: string; update_available: boolean; required: boolean;
  notes: string; title: string; published_at: string; release_url: string;
  download: (Download & { slot: Slot }) | null;
  my_clients: { os: string; version: string; last_seen: string }[];
  downloads: (Download & { slot: Slot })[];
};

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { status, data } = await request<T & { error?: string }>(method, path, body);
  if (status < 200 || status >= 300) {
    const d = data as { error?: string } | null;
    throw new ApiError(status, d && typeof d.error === 'string' ? d.error : `HTTP ${status}`, d);
  }
  return data;
}

/** The browser's OS and, on a Mac, whether it is Apple Silicon (a guess: Safari says Intel on both). */
export function browserOs(): { os: 'windows' | 'macos' | 'android' | ''; arch: string } {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return { os: 'android', arch: '' };
  if (/iPhone|iPad/i.test(ua)) return { os: '', arch: '' };
  if (/Macintosh|Mac OS X/i.test(ua)) return { os: 'macos', arch: '' };
  if (/Windows/i.test(ua)) return { os: 'windows', arch: 'x64' };
  return { os: '', arch: '' };
}

/** Version a < b, like the engine (1.1.9 < 1.1.10). */
export function isOlder(a: string, b: string) {
  const p = (v: string) => v.replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  if (!a || !b) return false;
  const x = p(a), y = p(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  }
  return false;
}

const A = '/api/vlab/admin/updates';
const real = {
  overview: () => call<UpdatesOverview>('GET', A),
  save: (b: SettingsInput) => call<UpdatesOverview>('PUT', A, b),
  check: () => call<UpdatesOverview>('POST', `${A}/check`),
  myClient: (os: string, arch: string) => call<MyClient>('GET', `/api/vlab/me/client?os=${encodeURIComponent(os)}&arch=${encodeURIComponent(arch)}`),
};

// --- mock: a newer engine and client on GitHub, users on four client versions -------------------

const delay = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 150));
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const GH = 'https://github.com/dskim1979';
const clientFiles = (v: string): Release['downloads'] => ({
  windows: { name: `MOAVI-Desk-${v}-x64.msi`, url: `${GH}/moavi-desk/releases/download/v${v}/MOAVI-Desk-${v}-x64.msi`, size: 121_610_673 },
  'windows-exe': { name: `moavi-desk-${v}-win-x64.exe`, url: `${GH}/moavi-desk/releases/download/v${v}/moavi-desk-${v}-win-x64.exe`, size: 195_124_174 },
  'macos-arm64': { name: `moavi-desk-${v}-macos-arm64.dmg`, url: `${GH}/moavi-desk/releases/download/v${v}/moavi-desk-${v}-macos-arm64.dmg`, size: 75_363_475 },
  'macos-x64': { name: `moavi-desk-${v}-macos-x64.dmg`, url: `${GH}/moavi-desk/releases/download/v${v}/moavi-desk-${v}-macos-x64.dmg`, size: 77_361_718 },
  android: { name: `moavi-desk-${v}-android.apk`, url: `${GH}/moavi-desk/releases/download/v${v}/moavi-desk-${v}-android.apk`, size: 86_691_779 },
});
const SERVER_NOTES = `## 새 기능
- 릴리스 업데이트 알림: 관리 콘솔 · 웹 포털 · 전용 클라이언트에서 새 버전 확인
- 설정 > 업데이트: 서버 · 클라이언트 버전, 사용자 클라이언트 분포, 최소 버전

## 고침
- 유지 관리 작업: 연결이 끊긴 세션은 사용 중으로 보지 않음

## 업데이트할 때
- 엔진과 콘솔을 같은 버전(v1.4.1)으로 올립니다.`;
const CLIENT_NOTES = `## 새 기능
- 새 버전 알림에서 바뀐 내용 보기 · 설치 (Windows는 MSI를 받아 바로 설치)
- 최소 버전보다 낮으면 로그인 전에 업데이트 안내

## 고침
- macOS: 창을 다시 열 때 데스크톱 목록이 비던 문제`;
const rel = (repo: string, v: string, notes: string, downloads: Release['downloads'] = {}, min = 60 * 5): Release => ({
  version: v, tag: `v${v}`, title: `MOAVI Desk ${v}`, notes, url: `${GH}/${repo}/releases/tag/v${v}`, published_at: ago(min), downloads,
});

let settings: UpdateSettings = {
  auto_check: true, client_source: 'github', client_pin: '',
  manual: { version: '', notes: '', published_at: '', downloads: { windows: '', 'windows-exe': '', 'macos-arm64': '', 'macos-x64': '', android: '' } },
};
let minVersion = '1.1.8';
let checkedAt = ago(95);
const ghClient = { '': rel('moavi-desk', '1.1.11', CLIENT_NOTES, clientFiles('1.1.11'), 60 * 3), '1.1.10': rel('moavi-desk', '1.1.10', '- 사용자 표시 (이니셜 배지)', clientFiles('1.1.10'), 60 * 24) } as Record<string, Release>;
const seen: { os: string; version: string; users: number; min: number }[] = [
  { os: 'windows', version: '1.1.11', users: 3, min: 40 }, { os: 'windows', version: '1.1.10', users: 41, min: 12 },
  { os: 'windows', version: '1.1.9', users: 18, min: 60 * 20 }, { os: 'windows', version: '1.1.7', users: 4, min: 60 * 24 * 6 },
  { os: 'macos', version: '1.1.10', users: 6, min: 90 }, { os: 'android', version: '1.1.9', users: 2, min: 60 * 30 },
];

function mockClient(): Release | null {
  if (settings.client_source === 'manual') {
    const m = settings.manual;
    if (!m.version) return null;
    const downloads: Release['downloads'] = {};
    for (const s of SLOTS) if (m.downloads[s]) downloads[s] = { name: m.downloads[s].split('/').pop() ?? '', url: m.downloads[s], size: 0 };
    return { version: m.version, title: `MOAVI Desk ${m.version}`, notes: m.notes, url: '', published_at: m.published_at, downloads, source: 'manual' };
  }
  const r = ghClient[settings.client_pin] ?? ghClient[''];
  return { ...r, source: 'github' };
}

function overview(): UpdatesOverview {
  const c = mockClient();
  const latest = c?.version ?? '';
  const state = (v: string): DistRow['state'] => (minVersion && isOlder(v, minVersion) ? 'old' : latest && isOlder(v, latest) ? 'update' : 'current');
  const dist = seen.map((s) => ({ os: s.os, version: s.version, users: s.users, last_seen: ago(s.min), state: state(s.version) }));
  return {
    server: { current_version: __APP_VERSION__, current_build: '2026.11.29', latest: rel('makus-vlab', '1.4.1', SERVER_NOTES), update_available: isOlder(__APP_VERSION__, '1.4.1'), install_method: 'docker' },
    console: { latest: rel('makus-vlab-console', '1.4.1', SERVER_NOTES) },
    client: { latest: c, min_version: minVersion, github: ghClient[settings.client_pin] ?? ghClient[''] },
    settings: structuredClone(settings),
    repos: { server: 'dskim1979/makus-vlab', console: 'dskim1979/makus-vlab-console', client: 'dskim1979/moavi-desk' },
    checked_at: checkedAt, errors: {}, air_gap: false,
    distribution: dist,
    users: {
      total: seen.reduce((n, s) => n + s.users, 0),
      outdated: seen.filter((s) => latest && isOlder(s.version, latest)).reduce((n, s) => n + s.users, 0),
      below_min: seen.filter((s) => minVersion && isOlder(s.version, minVersion)).reduce((n, s) => n + s.users, 0),
    },
    seen_days: 30,
  };
}

const mock: typeof real = {
  overview: () => delay(overview()),
  save: (b) => {
    if (b.client_pin && !ghClient[b.client_pin.replace(/^v/, '')]) {
      return Promise.reject(new ApiError(400, '모의 모드에는 1.1.10 만 고정할 수 있습니다', null));
    }
    const { manual, min_version, ...rest } = b;
    settings = { ...settings, ...rest, client_pin: (rest.client_pin ?? settings.client_pin).replace(/^v/, ''),
      manual: { ...settings.manual, ...(manual ?? {}), downloads: { ...settings.manual.downloads, ...(manual?.downloads ?? {}) } } };
    if (min_version !== undefined) minVersion = min_version.replace(/^v/, '');
    return delay(overview());
  },
  check: () => { checkedAt = new Date().toISOString(); return delay(overview()); },
  myClient: (os) => {
    const c = mockClient();
    const mine = os === 'macos' ? '' : '1.1.10';
    const order: Record<string, Slot[]> = { windows: ['windows', 'windows-exe'], macos: ['macos-arm64', 'macos-x64'], android: ['android'] };
    const slot = (order[os] ?? []).find((s) => c?.downloads[s]);
    return delay({
      os, latest_version: c?.version ?? '', min_version: minVersion, version: mine,
      update_available: !!(mine && c && isOlder(mine, c.version)), required: !!(mine && isOlder(mine, minVersion)),
      notes: c?.notes ?? '', title: c?.title ?? '', published_at: c?.published_at ?? '', release_url: c?.url ?? '',
      download: slot && c ? { slot, ...c.downloads[slot]! } : null,
      my_clients: mine ? [{ os, version: mine, last_seen: ago(30) }] : [],
      downloads: c ? SLOTS.filter((s) => c.downloads[s]).map((s) => ({ slot: s, ...c.downloads[s]! })) : [],
    });
  },
};

export const updatesApi = isMock ? mock : real;
