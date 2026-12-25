// 플랫폼 설정 > 시간 동기화 - makus-vlab pegaprox/api/vlab_ntp.py (pegaprox/vlab/ntp.py): one set of NTP
// servers for the bundled DC and every desktop, and how far each clock is from them.
import { ApiError, isMock, request } from './client';

export type NtpCheck = { host: string; ok: boolean; offset: number | null; delay: number | null; stratum: number | null; error: string };
export type NtpNode = { cluster: string; node: string; ok: boolean; offset: number | null; error: string };
export type NtpDc = {
  on: boolean; address: string; servers: string[];
  // off: no bundled DC · unknown: no state yet · stale: the DC has not written for 5 minutes
  // host: serving the host's clock (no servers) · synced / unsynced: following the servers or not yet
  // fallback: servers set, but chronyd could not follow them (no SYS_TIME, or a start error in the DC log): the host's clock as it is
  state: 'off' | 'unknown' | 'stale' | 'host' | 'synced' | 'unsynced' | 'fallback';
  mode: '' | 'serve' | 'discipline' | 'fallback';
  source: string; offset: number | null; stratum: number | null; at: number | null;
};
export type NtpFailed = { id: string; name: string; vmid: number; code: string; detail: string; at: string };
export type NtpStatus = {
  servers: string[]; updated_at: string; updated_by: string;
  desktop_servers: string[];                 // what the desktops are given: the DC's address when it runs
  warn_seconds: number;
  dc: NtpDc;
  engine: { ok: boolean; offset: number | null; server: string; error: string } | null;   // null: off
  checks: NtpCheck[];
  nodes: NtpNode[];
  desktops: { done: number; pending: number; failed: number; total: number };
  failed: NtpFailed[];
};

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { status, data } = await request<T & { error?: string }>(method, path, body);
  if (status < 200 || status >= 300) {
    const msg = data && typeof data === 'object' && typeof data.error === 'string' ? data.error : `HTTP ${status}`;
    throw new ApiError(status, msg, data);
  }
  return data;
}

const realApi = {
  status: () => call<NtpStatus>('GET', '/api/vlab/admin/ntp'),
  save: (servers: string[]) => call<{ servers: string[]; desktop_servers: string[] }>('PUT', '/api/vlab/admin/ntp', { servers }),
};
export type NtpApi = typeof realApi;

// --- mock -----------------------------------------------------------------------------------------

const delay = <T,>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));
let mockServers: string[] = [];
const HOST = /^[A-Za-z0-9][A-Za-z0-9.:-]*$/;

function mockStatus(): NtpStatus {
  const on = mockServers.length > 0;
  return {
    servers: mockServers, updated_at: '', updated_by: '', desktop_servers: on ? ['192.168.0.55'] : [], warn_seconds: 2,
    dc: { on: true, address: '192.168.0.55', servers: mockServers, state: on ? 'synced' : 'host', mode: on ? 'discipline' : 'serve', source: on ? mockServers[0] : '',
      offset: on ? 0.42 : null, stratum: on ? 3 : null, at: Date.now() / 1000 },
    engine: on ? { ok: true, offset: 0.42, server: mockServers[0], error: '' } : null,
    checks: mockServers.map((h, i) => ({ host: h, ok: i === 0, offset: i === 0 ? -0.42 : null, delay: i === 0 ? 0.004 : null,
      stratum: i === 0 ? 2 : null, error: i === 0 ? '' : 'timed out' })),
    nodes: on ? [{ cluster: 'TEST', node: 'pve1', ok: true, offset: 0.3, error: '' },
      { cluster: 'TEST', node: 'pve2', ok: true, offset: 3.8, error: '' }] : [],
    desktops: on ? { done: 11, pending: 2, failed: 1, total: 14 } : { done: 0, pending: 0, failed: 0, total: 0 },
    failed: on ? [{ id: 'd9', name: 'ubuntu-07', vmid: 309, code: 'NO_AGENT', detail: 'the QEMU guest agent does not answer', at: '' }] : [],
  };
}

const mockApi: NtpApi = {
  status: () => delay(mockStatus()),
  save: (servers) => {
    const bad = servers.find((x) => !HOST.test(x));
    if (bad) return Promise.reject(new ApiError(400, `${bad}: not a host name or an IP address`, {}));
    mockServers = servers;
    return delay({ servers, desktop_servers: servers.length ? ['192.168.0.55'] : [] });
  },
};

export const ntpApi: NtpApi = isMock ? mockApi : realApi;
