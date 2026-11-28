import { useCallback, useState } from 'react';
import { adminApi } from '../api/admin';
import type { Template } from '../api/types';
import { useLoad } from '../components/useLoad';
import { useI18n } from '../i18n';
import { checkCapacity, fmtBytes, WORKLOADS, type Workload } from './capacity';

// The '용량' line for anything that clones desktops from a template (deploy wizard, a pool's
// "Clone a template"): fits / caution (N+1) / over, next to what already runs. Advice only.

export function useCapacity(clusterId: string, add: { spec?: Template['spec']; count: number; full: boolean } | null) {
  const { pick } = useI18n();
  const [workload, setWorkload] = useState<Workload>('knowledge');
  const nodes = useLoad(useCallback(() => (clusterId ? adminApi.nodes(clusterId) : Promise.resolve([])), [clusterId]), [clusterId]);
  const storage = useLoad(useCallback(() => (clusterId ? adminApi.storage(clusterId).catch(() => []) : Promise.resolve([])), [clusterId]), [clusterId]);
  const spec = add?.spec;
  const cap = add && spec?.cpu && spec.memory_gb && nodes.state === 'ok'
    ? checkCapacity(nodes.data, storage.state === 'ok' ? storage.data : null,
      { count: add.count, cpu: spec.cpu, memGb: spec.memory_gb, diskGb: spec.disk_gb, full: add.full }, workload) : null;
  const why = cap?.reasons.map((x) => pick(x)).join(' · ') ?? '';
  return { cap, why, workload, setWorkload, nodesState: nodes.state, picked: !!spec };
}

export function CapacityLine({ c }: { c: ReturnType<typeof useCapacity> }) {
  const { pick } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  const { cap, why, workload, setWorkload, nodesState, picked } = c;
  return (
    <span className="dw-cap">
      <select value={workload} onChange={(e) => setWorkload(e.target.value as Workload)} aria-label={L('작업 유형', 'Workload')}>
        {WORKLOADS.map((w) => <option key={w.id} value={w.id}>{pick(w)} ({w.ratio[0]}~{w.ratio[1]}:1)</option>)}
      </select>
      {cap ? <>
        <span className={`st-badge ${cap.level === 'ok' ? 'st-ok' : cap.level === 'warn' ? 'st-warn' : 'st-danger'}`}>
          {{ ok: L('여유', 'Fits'), warn: L('주의', 'Caution'), over: L('넘침', 'Over') }[cap.level]}</span>
        <span>{why || L(`메모리 ${Math.round(cap.mem.pct * 100)}% · vCPU ${Math.round(cap.cpu.ratio * 10) / 10}:1${cap.disk ? ` · 디스크 ${fmtBytes(cap.disk.need)} / 여유 ${fmtBytes(cap.disk.free)}` : ''}`,
          `memory ${Math.round(cap.mem.pct * 100)}% · vCPU ${Math.round(cap.cpu.ratio * 10) / 10}:1${cap.disk ? ` · disk ${fmtBytes(cap.disk.need)} / ${fmtBytes(cap.disk.free)} free` : ''}`)}</span>
        <small className="muted dw-cap-base">{L(`켜진 VM 포함 · 노드 ${cap.nodes}대 ${fmtBytes(cap.mem.total)} · 코어 ${cap.cpu.cores}${cap.cpu.threads ? '(스레드)' : ''}${cap.stoppedCounted ? ' · 꺼진 VM도 셈' : ''}`,
          `with running VMs · ${cap.nodes} nodes ${fmtBytes(cap.mem.total)} · ${cap.cpu.cores} cores${cap.cpu.threads ? ' (threads)' : ''}${cap.stoppedCounted ? ' · stopped VMs counted' : ''}`)}</small>
      </> : <span className="muted">{nodesState === 'loading' ? L('노드 읽는 중…', 'Reading nodes…')
        : nodesState === 'error' ? L('노드를 읽지 못해 점검 못 함', 'Could not read the nodes')
        : picked ? L('템플릿 사양을 몰라 점검 못 함', 'Template size unknown') : L('템플릿을 고르면 점검합니다', 'Pick a template to check')}</span>}
    </span>
  );
}
