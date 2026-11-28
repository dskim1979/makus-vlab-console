import type { ClusterNode, ClusterStorage } from '../api/types';

// 데스크톱 배포 > 검토: will the new desktops fit next to what already runs?
// Memory: running guests + the new desktops <= 85% of the usable nodes' memory, and still fits when
// the biggest node is gone (N+1). CPU: vCPU per physical core within the workload's ratio
// (구축 매뉴얼 1장 사이징). Disk: the new disks against the freest VM storage. Advice, not a block.

export type Workload = 'light' | 'knowledge' | 'lab' | 'design';
export const WORKLOADS: { id: Workload; ko: string; en: string; ratio: [number, number] }[] = [
  { id: 'light', ko: '가벼운 업무', en: 'Light work', ratio: [6, 8] },
  { id: 'knowledge', ko: '지식 업무', en: 'Knowledge work', ratio: [4, 5] },
  { id: 'lab', ko: '실습 · 개발', en: 'Lab / dev', ratio: [2, 4] },
  { id: 'design', ko: '설계 · 3D', en: 'Design / 3D', ratio: [1, 2] },
];

export const MEM_LIMIT = 0.85;
export const LINKED_DISK = 0.2;   // a linked clone is counted at 20% of the template's disk

export type Level = 'ok' | 'warn' | 'over';
export type Limit = 'mem' | 'cpu' | 'disk';
export type Reason = { level: Exclude<Level, 'ok'>; ko: string; en: string };
export type Capacity = {
  level: Level;
  reasons: Reason[];
  mem: { run: number; add: number; need: number; total: number; usable: number; pct: number; n1Total: number };
  cpu: { need: number; cores: number; ratio: number; n1Ratio: number | null; limit: number; threads: boolean };
  max: { n1: number; safe: number; n1By: Limit; safeBy: Limit };   // desktops of this size that fit with a node down / within 85%, and what runs out first
  disk: { each: number; count: number; need: number; free: number; total: number; used: number; pctAfter: number; storage: string; full: boolean } | null;
  diskStorage: string | null;   // the storage asked for but not found in the list
  nodes: number;
  stoppedCounted: boolean;   // the engine had no running sums, so stopped guests are in too
};

const GB = 1024 ** 3;
const r1 = (x: number) => Math.round(x * 10) / 10;
export const fmtBytes = (b: number) => (b >= 10 * 1024 ** 4 ? `${r1(b / 1024 ** 4)} TB` : `${Math.round(b / GB)} GB`);
export const fmtDisk = (b: number) => (b >= 1024 ** 4 ? `${r1(b / 1024 ** 4)} TB` : `${Math.round(b / GB)} GB`);   // storage reads better in TB

export function checkCapacity(
  nodes: ClusterNode[], storage: ClusterStorage[] | null,
  add: { count: number; cpu: number; memGb: number; diskGb?: number; full: boolean; storage?: string; node?: string }, workload: Workload,
): Capacity | null {
  const usable = nodes.filter((n) => n.online && !n.maintenance && n.mem_total > 0);
  if (!usable.length) return null;
  const stoppedCounted = nodes.some((n) => n.mem_running === undefined);
  const runMem = nodes.reduce((a, n) => a + (n.mem_running ?? n.mem_given ?? 0), 0);
  const runCpu = nodes.reduce((a, n) => a + (n.vcpus_running ?? n.vcpus_given ?? 0), 0);
  const threads = usable.some((n) => !n.cores);
  const coresOf = (n: ClusterNode) => (n.cores || n.cpus || 0);

  const total = usable.reduce((a, n) => a + n.mem_total, 0);
  const biggest = usable.reduce((m, n) => (n.mem_total > m.mem_total ? n : m), usable[0]);
  const n1Total = usable.length > 1 ? total - biggest.mem_total : 0;
  const memNeed = runMem + add.count * add.memGb * GB;

  const cores = usable.reduce((a, n) => a + coresOf(n), 0);
  const maxCores = Math.max(...usable.map(coresOf));
  const cpuNeed = runCpu + add.count * add.cpu;
  const wl = WORKLOADS.find((w) => w.id === workload)!;
  const limit = wl.ratio[1];
  const ratio = cores ? cpuNeed / cores : Infinity;
  const n1Ratio = usable.length > 1 && cores - maxCores > 0 ? cpuNeed / (cores - maxCores) : null;

  const reasons: Reason[] = [];
  const pct = memNeed / total;
  if (pct > MEM_LIMIT) reasons.push({ level: 'over', ko: `메모리 ${fmtBytes(memNeed)} > 사용 가능 ${fmtBytes(total * MEM_LIMIT)}`, en: `memory ${fmtBytes(memNeed)} > usable ${fmtBytes(total * MEM_LIMIT)}` });
  else if (usable.length < 2) reasons.push({ level: 'warn', ko: '노드가 1대라 N+1 여유 없음', en: 'one node, no N+1 headroom' });
  else if (memNeed > n1Total) reasons.push({ level: 'warn', ko: `노드 1대 빠지면 메모리 부족 (${fmtBytes(memNeed)} / ${fmtBytes(n1Total)})`, en: `memory short with one node down (${fmtBytes(memNeed)} / ${fmtBytes(n1Total)})` });

  const per = (x: number) => ({ ko: `코어 1개에 vCPU ${r1(x)}개 (${wl.ko} 기준 ${limit}개)`, en: `${r1(x)} vCPU per core (${wl.en} limit ${limit})` });
  if (ratio > limit) reasons.push({ level: 'over', ...per(ratio) });
  else if (n1Ratio !== null && n1Ratio > limit) { const t = per(n1Ratio); reasons.push({ level: 'warn', ko: `노드 1대 빠지면 ${t.ko}`, en: `${t.en} with one node down` }); }

  // disk: the storage the clones land on (picked for a full clone, the template's for a linked one);
  // a node-local storage of that name counts on the template's node. PVE's free figure (after replicas).
  let disk: Capacity['disk'] = null;
  const same = (storage ?? []).filter((x) => x.storage === add.storage && x.total > 0);
  const st = same.find((x) => !add.node || x.shared || x.nodes.includes(add.node)) ?? same[0];
  const diskEach = add.diskGb ? add.diskGb * GB * (add.full ? 1 : LINKED_DISK) : 0;
  if (diskEach && st) {
    const need = add.count * diskEach;
    const pctAfter = (st.used + need) / st.total;
    disk = { each: diskEach, count: add.count, need, free: st.total - st.used, total: st.total, used: st.used, pctAfter, storage: st.storage, full: add.full };
    if (need > disk.free) reasons.push({ level: 'over', ko: `디스크 ${fmtDisk(need)} > 여유 ${fmtDisk(disk.free)} (${st.storage})`, en: `disk ${fmtDisk(need)} > free ${fmtDisk(disk.free)} (${st.storage})` });
    else if (pctAfter > MEM_LIMIT) reasons.push({ level: 'warn', ko: `${st.storage} 사용률 ${Math.round(pctAfter * 100)}%로 오름 (기준 85%)`, en: `${st.storage} goes to ${Math.round(pctAfter * 100)}% (limit 85%)` });
  }

  // how many of this size fit, and which runs out first; never below 0
  const fit = (room: number, each: number) => (each > 0 ? Math.max(0, Math.floor(room / each)) : Infinity);
  const memEach = add.memGb * GB;
  const n1Cores = cores - maxCores;
  const least = (c: [Limit, number][]) => c.reduce((m, x) => (x[1] < m[1] ? x : m));
  const diskFit = disk ? fit(disk.total * MEM_LIMIT - disk.used, diskEach) : Infinity;
  const [safeBy, safe] = least([['mem', fit(total * MEM_LIMIT - runMem, memEach)], ['cpu', fit(limit * cores - runCpu, add.cpu)], ['disk', diskFit]]);
  const [n1By, n1] = usable.length > 1
    ? least([['mem', fit(n1Total - runMem, memEach)], ['cpu', fit(limit * n1Cores - runCpu, add.cpu)], ['disk', diskFit]])
    : ['mem' as Limit, 0];
  const max = { safe, safeBy, n1: Math.min(n1, safe), n1By: n1 <= safe ? n1By : safeBy };
  const level: Level = reasons.some((x) => x.level === 'over') ? 'over' : reasons.length ? 'warn' : 'ok';
  return {
    level, reasons, nodes: usable.length, stoppedCounted, disk, diskStorage: !st && diskEach && add.storage ? add.storage : null,
    mem: { run: runMem, add: add.count * memEach, need: memNeed, total, usable: total * MEM_LIMIT, pct, n1Total },
    max,
    cpu: { need: cpuNeed, cores, ratio, n1Ratio, limit, threads },
  };
}
