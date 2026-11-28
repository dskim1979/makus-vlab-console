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
export type Reason = { level: Exclude<Level, 'ok'>; ko: string; en: string };
export type Capacity = {
  level: Level;
  reasons: Reason[];
  mem: { run: number; add: number; need: number; total: number; usable: number; pct: number; n1Total: number };
  cpu: { need: number; cores: number; ratio: number; n1Ratio: number | null; limit: number; threads: boolean };
  max: { n1: number; safe: number };   // desktops of this size that fit with a node down / within 85%
  disk: { need: number; free: number; storage: string } | null;
  nodes: number;
  stoppedCounted: boolean;   // the engine had no running sums, so stopped guests are in too
};

const GB = 1024 ** 3;
const r1 = (x: number) => Math.round(x * 10) / 10;
export const fmtBytes = (b: number) => (b >= 10 * 1024 ** 4 ? `${r1(b / 1024 ** 4)} TB` : `${Math.round(b / GB)} GB`);

export function checkCapacity(
  nodes: ClusterNode[], storage: ClusterStorage[] | null,
  add: { count: number; cpu: number; memGb: number; diskGb?: number; full: boolean }, workload: Workload,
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

  let disk: Capacity['disk'] = null;
  const pools = (storage ?? []).filter((s) => s.content.includes('images') && s.status === 'available' && s.total > 0);
  if (add.diskGb && pools.length) {
    const best = pools.reduce((m, s) => (s.total - s.used > m.total - m.used ? s : m), pools[0]);
    const need = add.count * add.diskGb * GB * (add.full ? 1 : LINKED_DISK);
    disk = { need, free: best.total - best.used, storage: best.storage };
    if (need > disk.free) reasons.push({ level: 'over', ko: `디스크 ${fmtBytes(need)} > 여유 ${fmtBytes(disk.free)} (${best.storage})`, en: `disk ${fmtBytes(need)} > free ${fmtBytes(disk.free)} (${best.storage})` });
    else if (best.used + need > best.total * MEM_LIMIT) reasons.push({ level: 'warn', ko: `${best.storage} 사용률 ${Math.round((best.used + need) / best.total * 100)}%로 오름`, en: `${best.storage} goes to ${Math.round((best.used + need) / best.total * 100)}%` });
  }

  // how many of this size fit: memory and CPU (and disk for the 85% figure), never below 0
  const fit = (room: number, each: number) => (each > 0 ? Math.max(0, Math.floor(room / each)) : Infinity);
  const memEach = add.memGb * GB;
  const diskEach = add.diskGb ? add.diskGb * GB * (add.full ? 1 : LINKED_DISK) : 0;
  const n1Cores = cores - maxCores;
  const max = {
    safe: Math.min(fit(total * MEM_LIMIT - runMem, memEach), fit(limit * cores - runCpu, add.cpu), disk ? fit(disk.free, diskEach) : Infinity),
    n1: usable.length > 1 ? Math.min(fit(n1Total - runMem, memEach), fit(limit * n1Cores - runCpu, add.cpu)) : 0,
  };
  max.n1 = Math.min(max.n1, max.safe);
  const level: Level = reasons.some((x) => x.level === 'over') ? 'over' : reasons.length ? 'warn' : 'ok';
  return {
    level, reasons, nodes: usable.length, stoppedCounted, disk,
    mem: { run: runMem, add: add.count * memEach, need: memNeed, total, usable: total * MEM_LIMIT, pct, n1Total },
    max,
    cpu: { need: cpuNeed, cores, ratio, n1Ratio, limit, threads },
  };
}
