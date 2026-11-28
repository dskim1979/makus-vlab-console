import { useCallback, useState } from 'react';
import { adminApi } from '../api/admin';
import { useLoad } from '../components/useLoad';
import { useI18n } from '../i18n';
import { checkCapacity, fmtBytes, WORKLOADS, type Workload } from './capacity';

// The '용량' block for anything that clones desktops from a template (deploy wizard, a pool's
// "Clone a template"): fits / caution (N+1) / over next to what already runs, the sums behind it
// (memory first), and how many of this size fit. Advice only.

export type CloneSize = { cpu: number; memGb: number; diskGb?: number; count: number; full: boolean };

export function useCapacity(clusterId: string, add: CloneSize | null) {
  const { pick } = useI18n();
  const [workload, setWorkload] = useState<Workload>('knowledge');
  const nodes = useLoad(useCallback(() => (clusterId ? adminApi.nodes(clusterId) : Promise.resolve([])), [clusterId]), [clusterId]);
  const storage = useLoad(useCallback(() => (clusterId ? adminApi.storage(clusterId).catch(() => []) : Promise.resolve([])), [clusterId]), [clusterId]);
  const cap = add && add.cpu > 0 && add.memGb > 0 && nodes.state === 'ok'
    ? checkCapacity(nodes.data, storage.state === 'ok' ? storage.data : null, add, workload) : null;
  const why = cap?.reasons.map((x) => pick(x)).join(' · ') ?? '';
  return { cap, why, workload, setWorkload, nodesState: nodes.state, picked: !!add };
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function CapacityLine({ c }: { c: ReturnType<typeof useCapacity> }) {
  const { pick } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  const { cap, why, workload, setWorkload, nodesState, picked } = c;
  const wl = WORKLOADS.find((w) => w.id === workload)!;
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
          {cap.disk && <><dt>{L('디스크', 'Disk')}</dt>
            <dd>{L(`새 VM ${fmtBytes(cap.disk.need)} / 여유 ${fmtBytes(cap.disk.free)} (${cap.disk.storage})`, `new ${fmtBytes(cap.disk.need)} / free ${fmtBytes(cap.disk.free)} (${cap.disk.storage})`)}</dd></>}
          <dt>{L('최대', 'At most')}</dt>
          <dd>{L('이 사양으로 노드 1대 빠져도 ', 'this size: ')}<b>{cap.max.n1}</b>{L('대 · 85% 기준 ', ' with a node down · ')}<b>{cap.max.safe}</b>{L('대', ' within 85%')}</dd>
          {cap.stoppedCounted && <><dt /><dd>{L('엔진이 켜진 VM 합을 주지 않아 꺼진 VM도 셈', 'Stopped VMs counted (older engine)')}</dd></>}
        </dl>
      ) : <span className="muted">{nodesState === 'loading' ? L('노드 읽는 중…', 'Reading nodes…')
        : nodesState === 'error' ? L('노드를 읽지 못해 점검 못 함', 'Could not read the nodes')
        : picked ? L('vCPU · 메모리를 넣으면 점검합니다', 'Give vCPU and memory to check') : L('템플릿을 고르면 점검합니다', 'Pick a template to check')}</span>}
    </div>
  );
}
