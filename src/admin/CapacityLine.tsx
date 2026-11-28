import { useCallback, useEffect, useState } from 'react';
import type { ClusterStorage, Template } from '../api/types';
import { adminApi } from '../api/admin';
import { useLoad } from '../components/useLoad';
import { useI18n } from '../i18n';
import { checkCapacity, fmtBytes, fmtDisk, LINKED_DISK, WORKLOADS, type Limit, type Workload } from './capacity';

// The '용량' block for anything that clones desktops from a template (deploy wizard, a pool's
// "Clone a template"): fits / caution (N+1) / over next to what already runs, the sums behind it
// (memory first), and how many of this size fit. Advice only.

export type CloneSize = { cpu: number; memGb: number; diskGb?: number; count: number; full: boolean; storage?: string; node?: string };

export function useCapacity(clusterId: string, add: CloneSize | null) {
  const { pick } = useI18n();
  const [workload, setWorkload] = useState<Workload>('knowledge');
  const nodes = useLoad(useCallback(() => (clusterId ? adminApi.nodes(clusterId) : Promise.resolve([])), [clusterId]), [clusterId]);
  const storage = useLoad(useCallback(() => (clusterId ? adminApi.storage(clusterId).catch(() => []) : Promise.resolve([])), [clusterId]), [clusterId]);
  const cap = add && add.cpu > 0 && add.memGb > 0 && nodes.state === 'ok'
    ? checkCapacity(nodes.data, storage.state === 'ok' ? storage.data : null, add, workload) : null;
  const why = cap?.reasons.map((x) => pick(x)).join(' · ') ?? '';
  return { cap, why, workload, setWorkload, nodesState: nodes.state, picked: !!add, storages: storage.state === 'ok' ? storage.data : [] };
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function CapacityLine({ c }: { c: ReturnType<typeof useCapacity> }) {
  const { pick } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  const { cap, why, workload, setWorkload, nodesState, picked } = c;
  const wl = WORKLOADS.find((w) => w.id === workload)!;
  const by = (x: Limit) => L(` (${{ mem: '메모리', cpu: 'CPU', disk: '디스크' }[x]}가 먼저 참)`, ` (${x === 'mem' ? 'memory' : x === 'cpu' ? 'CPU' : 'disk'} runs out first)`);
  return (
    <div className="cap-box">
      <div className="cap-head">
        <select value={workload} onChange={(e) => setWorkload(e.target.value as Workload)} aria-label={L('작업 유형', 'Workload')}>
          {WORKLOADS.map((w) => <option key={w.id} value={w.id}>{L(`${w.ko} · 코어 1개에 vCPU ${w.ratio[1]}개까지`, `${w.en} · up to ${w.ratio[1]} vCPU per core`)}</option>)}
        </select>
        {cap && <>
          <span className={`st-badge ${cap.level === 'ok' ? 'st-ok' : cap.level === 'warn' ? 'st-warn' : 'st-danger'}`}>
            {{ ok: L('여유', 'Fits'), warn: L('주의', 'Caution'), over: L('넘침', 'Over') }[cap.level]}</span>
          {why && <span className="cap-why">{why}</span>}
        </>}
      </div>
      {cap ? (
        <dl className="cap-sums">
          <dt>{L('메모리', 'Memory')}</dt>
          <dd>{L(`켜진 VM ${fmtBytes(cap.mem.run)} + 새 VM ${fmtBytes(cap.mem.add)} = `, `running ${fmtBytes(cap.mem.run)} + new ${fmtBytes(cap.mem.add)} = `)}
            <b>{fmtBytes(cap.mem.need)}</b>{L(` / 사용 가능 ${fmtBytes(cap.mem.usable)} (노드 ${cap.nodes}대 ${fmtBytes(cap.mem.total)}의 85%)`, ` / usable ${fmtBytes(cap.mem.usable)} (85% of ${cap.nodes} nodes, ${fmtBytes(cap.mem.total)})`)}</dd>
          <dt>CPU</dt>
          <dd>{L(`코어 1개에 vCPU `, '')}<b>{r1(cap.cpu.ratio)}</b>{L(`개 (${wl.ko} 기준 ${cap.cpu.limit}개) · vCPU ${cap.cpu.need} / 코어 ${cap.cpu.cores}${cap.cpu.threads ? '(스레드)' : ''}`,
            ` vCPU per core (${wl.en} limit ${cap.cpu.limit}) · ${cap.cpu.need} vCPU / ${cap.cpu.cores} cores${cap.cpu.threads ? ' (threads)' : ''}`)}</dd>
          <dt>{L('디스크', 'Disk')}</dt>
          {cap.disk ? <dd>
            {cap.disk.full
              ? L(`새 VM ${cap.disk.count}대 × ${fmtBytes(cap.disk.each)} = `, `${cap.disk.count} new × ${fmtBytes(cap.disk.each)} = `)
              : L(`새 VM ${cap.disk.count}대 × ${fmtBytes(cap.disk.each / LINKED_DISK)} × 20% = `, `${cap.disk.count} new × ${fmtBytes(cap.disk.each / LINKED_DISK)} × 20% = `)}
            <b>{fmtDisk(cap.disk.need)}</b>
            {L(` / 여유 ${fmtDisk(cap.disk.free)} (${cap.disk.storage}) → 사용률 `, ` / free ${fmtDisk(cap.disk.free)} (${cap.disk.storage}) → `)}<b>{Math.round(cap.disk.pctAfter * 100)}%</b>
            {!cap.disk.full && <span className="cap-note">{L(' · 연결 복제: 처음 20%로 셈, 쓰면 커짐', ' · linked clone: counted at 20%, grows with use')}</span>}
          </dd> : <dd>{cap.diskStorage ? L(`스토리지 ${cap.diskStorage}를 찾지 못해 점검 못 함`, `Storage ${cap.diskStorage} not found`) : L('디스크 크기나 스토리지를 몰라 점검 못 함', 'Disk size or storage unknown')}</dd>}
          <dt>{L('최대', 'At most')}</dt>
          <dd>{L('이 사양으로 노드 1대 빠져도 ', 'this size: ')}<b>{cap.max.n1}</b>{L('대', ' with a node down')}{by(cap.max.n1By)}
            {L(' · 85% 기준 ', ' · ')}<b>{cap.max.safe}</b>{L('대', ' within 85%')}{by(cap.max.safeBy)}</dd>
          {cap.stoppedCounted && <><dt /><dd>{L('엔진이 켜진 VM 합을 주지 않아 꺼진 VM도 셈', 'Stopped VMs counted (older engine)')}</dd></>}
        </dl>
      ) : <span className="muted">{nodesState === 'loading' ? L('노드 읽는 중…', 'Reading nodes…')
        : nodesState === 'error' ? L('노드를 읽지 못해 점검 못 함', 'Could not read the nodes')
        : picked ? L('vCPU · 메모리를 넣으면 점검합니다', 'Give vCPU and memory to check') : L('템플릿을 고르면 점검합니다', 'Pick a template to check')}</span>}
    </div>
  );
}

// VM 1대 사양: vCPU, memory and disk default to the template; the disk only grows. A full clone
// can go to another storage; a linked clone stays on the template's.
const SYS_DISK = /^(scsi|virtio|sata|ide)\d+$|^rootfs$/;
export function templateStorage(tpl: Template | null) {
  const d = tpl?.disks?.find((x) => SYS_DISK.test(x.key)) ?? tpl?.disks?.[0];
  return d?.storage ?? '';
}

export function useCloneSize(tpl: Template | null, full: boolean) {
  const [vcpu, setVcpu] = useState(0);
  const [memGb, setMemGb] = useState(0);
  const [diskGb, setDiskGb] = useState(0);
  const [storage, setStorage] = useState('');
  const tplStorage = templateStorage(tpl);
  useEffect(() => {
    setVcpu(tpl?.spec.cpu ?? 0); setMemGb(tpl?.spec.memory_gb ?? 0); setDiskGb(tpl?.spec.disk_gb ?? 0); setStorage(templateStorage(tpl));
  }, [tpl]);
  const minDisk = tpl?.spec.disk_gb ?? 1;
  const target = full ? storage || tplStorage : tplStorage;
  const extras = tpl ? {
    ...(vcpu > 0 && vcpu !== tpl.spec.cpu ? { cores: vcpu } : {}),
    ...(memGb > 0 && memGb !== tpl.spec.memory_gb ? { memory_mb: Math.round(memGb * 1024) } : {}),
    ...(diskGb > minDisk ? { disk_gb: diskGb } : {}),
    ...(full && storage && storage !== tplStorage ? { storage } : {}),
  } : {};
  const problem = tpl && (vcpu < 1 || memGb < 1) ? 'size' as const : tpl?.spec.disk_gb && diskGb < tpl.spec.disk_gb ? 'disk' as const : null;
  return { tpl, full, vcpu, setVcpu, memGb, setMemGb, diskGb, setDiskGb, storage, setStorage, tplStorage, target, minDisk, extras, problem };
}

export function sizeFor(z: ReturnType<typeof useCloneSize>, count: number): CloneSize | null {
  return z.tpl ? { cpu: z.vcpu, memGb: z.memGb, diskGb: z.diskGb || undefined, count, full: z.full, storage: z.target || undefined, node: z.tpl.node } : null;
}

export function CloneSizeFields({ z, storages }: { z: ReturnType<typeof useCloneSize>; storages: ClusterStorage[] }) {
  const { pick } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  if (!z.tpl) return null;
  const node = z.tpl.node;
  const opts = [...new Map(storages.filter((x) => x.content.includes('images') && (x.shared || x.nodes.includes(node))).map((x) => [x.storage, x])).values()];
  const num = (v: string, hi: number) => Math.max(0, Math.min(hi, Number(v) || 0));
  return (
    <>
      <div className="form-row form-row-three">
        <label><span>{L('VM 1대 vCPU', 'vCPU per VM')}</span>
          <input type="number" min={1} max={512} required value={z.vcpu || ''} onChange={(e) => z.setVcpu(num(e.target.value, 512))} /></label>
        <label><span>{L('VM 1대 메모리 (GB)', 'Memory per VM (GB)')}</span>
          <input type="number" min={1} max={4096} required value={z.memGb || ''} onChange={(e) => z.setMemGb(num(e.target.value, 4096))} /></label>
        <label><span>{L('VM 1대 디스크 (GB)', 'Disk per VM (GB)')}</span>
          <input type="number" min={z.minDisk} max={65536} value={z.diskGb || ''} onChange={(e) => z.setDiskGb(num(e.target.value, 65536))} /></label>
      </div>
      {z.full ? (
        <label><span>{L('저장할 스토리지', 'Storage')}</span>
          <select value={z.storage || z.tplStorage} onChange={(e) => z.setStorage(e.target.value)}>
            {!opts.some((x) => x.storage === (z.storage || z.tplStorage)) && <option value={z.storage || z.tplStorage}>{z.storage || z.tplStorage || L('템플릿과 같은 곳', 'Same as the template')}</option>}
            {opts.map((x) => <option key={x.storage} value={x.storage}>{x.storage} · {L('여유', 'free')} {fmtDisk(x.total - x.used)}</option>)}
          </select></label>
      ) : <small className="muted">{L(`연결 복제는 템플릿 스토리지(${z.tplStorage || '?'})에 만듭니다.`, `A linked clone stays on the template's storage (${z.tplStorage || '?'}).`)}</small>}
      <small className="muted">{L(`기본값은 템플릿 사양입니다. 디스크는 ${z.minDisk} GB보다 작게 못 하며, 바꾼 값은 복제가 끝난 뒤 적용됩니다.`,
        `Defaults to the template; the disk cannot go below ${z.minDisk} GB. Changes apply once each clone is done.`)}</small>
      {z.problem === 'disk' && <div className="alert small">{L(`디스크는 템플릿(${z.minDisk} GB)보다 작게 못 합니다.`, `The disk cannot be below the template (${z.minDisk} GB).`)}</div>}
    </>
  );
}
