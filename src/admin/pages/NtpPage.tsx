import { useEffect, useState, type FormEvent } from 'react';
import { ntpApi, type NtpStatus } from '../../api/ntp';
import { HowTo } from '../../components/HowTo';
import { LoadState } from '../../components/LoadState';
import { useLoad } from '../../components/useLoad';
import { SettingsSection, SettingsShell, SettingsStatus } from '../../components/SettingsShell';
import { useI18n } from '../../i18n';

// 플랫폼 설정 > 시간 동기화: the NTP servers the bundled DC and every desktop follow (makus-vlab
// pegaprox/vlab/ntp.py), and how far each clock is from them. Proxmox nodes are shown, never changed.

export function NtpPage() {
  const s = useLoad(ntpApi.status);
  return <LoadState value={s} retry={s.reload}>{(v) => <NtpView v={v} reload={s.reload} />}</LoadState>;
}

const sec = (x: number) => `${x > 0 ? '+' : ''}${Math.abs(x) < 10 ? x.toFixed(2) : x.toFixed(0)}`;

const FAIL_KO: Record<string, string> = {
  NO_AGENT: '게스트 에이전트가 응답하지 않습니다(qemu-guest-agent 설치, VM 옵션 agent 켜기).',
  AGENT_EXEC_DISABLED: '게스트 에이전트의 명령 실행이 꺼져 있습니다.',
  AGENT_ERROR: '게스트 에이전트 명령이 실패했습니다.',
  TIMEOUT: '시간 안에 답이 없습니다. 잠시 뒤 다시 시도합니다.',
  CONFIG_FAILED: 'VM 안에서 시간 설정을 바꾸지 못했습니다.',
  NO_TOOLS: 'VM에 시간 동기화 프로그램(chrony · systemd-timesyncd)이 없습니다.',
};

function NtpView({ v, reload }: { v: NtpStatus; reload: () => void }) {
  const { pick } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  const [text, setText] = useState(v.servers.join(', '));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  useEffect(() => { setText(v.servers.join(', ')); }, [v.servers]);

  const on = v.servers.length > 0;
  const warn = v.warn_seconds;
  const far = (x: number | null) => x === null || Math.abs(x) > warn;
  const offset = (ok: boolean, x: number | null, error: string) => (ok && x !== null
    ? <span className={far(x) ? 't-bad' : undefined} style={far(x) ? { fontWeight: 600 } : undefined}>{sec(x)}{L('초', ' s')}</span>
    : <span className="t-bad" style={{ fontWeight: 600 }}>{error || L('응답 없음', 'No answer')}</span>);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setNotice(null);
    try {
      const list = text.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
      await ntpApi.save(list);
      setNotice({ kind: 'info', text: list.length ? L('저장했습니다. 몇 분 안에 DC와 데스크톱에 적용됩니다.', 'Saved. The DC and desktops follow within minutes.')
        : L('껐습니다. MOAVI가 넣은 설정을 데스크톱에서 되돌립니다.', 'Turned off. Desktops get their own setting back.') });
      reload();
    } catch (err) {
      setNotice({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const dc = v.dc;
  const dcText: Record<NtpStatus['dc']['state'], string> = {
    off: L('안 씀', 'Off'), unknown: L('상태 모름', 'Unknown'), stale: L('5분 넘게 소식 없음', 'No word for 5 minutes'),
    host: L('서버 시계 사용', 'Host clock'), synced: L('동기화됨', 'In sync'), unsynced: L('동기화 안 됨', 'Not in sync'),
    fallback: L('시계 맞추기 실패', 'Could not set the clock'),
  };
  const dcBad = dc.on && on && dc.state !== 'synced';
  const d = v.desktops;
  const sections = [{ id: 'servers', title: L('NTP 서버', 'NTP servers') }, { id: 'clocks', title: L('시계 상태', 'Clocks') },
    { id: 'desktops', title: L('데스크톱', 'Desktops') }];

  return (
    <form className="settings sform" onSubmit={save}>
      <SettingsShell sections={sections}
        status={(
          <SettingsStatus items={[
            { label: L('NTP 서버', 'NTP servers'), value: on ? v.servers.join(', ') : L('꺼짐', 'Off'), tone: on ? 'ok' : 'off' },
            { label: L('내장 DC', 'Bundled DC'), value: dcText[dc.state], tone: !dc.on ? 'off' : dcBad ? 'warn' : 'ok' },
            { label: L('데스크톱', 'Desktops'), value: on ? `${d.done} / ${d.total}` : '-', tone: !on ? 'off' : d.failed ? 'warn' : 'ok' },
          ]} />
        )}
        footer={(
          <div className="form-actions">
            {notice && <div className={`alert small ${notice.kind === 'error' ? 'error' : 'info'}`} role="status">{notice.text}</div>}
            <button type="button" className="btn" disabled={busy} onClick={reload}>{L('다시 확인', 'Check again')}</button>
            <button type="submit" className="btn primary" disabled={busy}>{L('저장', 'Save')}</button>
          </div>
        )}>
        <SettingsSection id="servers" title={L('NTP 서버', 'NTP servers')}
          desc={L('내장 DC와 모든 데스크톱이 이 서버에 시간을 맞춥니다.', 'The bundled DC and every desktop keep time from these servers.')}>
          <label><span>{L('서버 (쉼표로 4개까지, 비우면 꺼짐)', 'Servers (up to 4, comma separated; empty is off)')}</span>
            <input value={text} placeholder="time.example.com, 10.0.0.1" onChange={(e) => setText(e.target.value)} /></label>
          {on && v.desktop_servers.length > 0 && (
            <small className="muted">{L('데스크톱이 받는 서버', 'Desktops are given')}: <code>{v.desktop_servers.join(', ')}</code></small>
          )}
          <HowTo>
            <ul>
              <li>{L('내장 DC를 쓰면 DC가 이 서버로 MOAVI 서버(호스트)의 시계를 맞추고 그 시계를 데스크톱에 알려 줍니다. 로그인(Kerberos)·엔진·데스크톱이 모두 같은 시계를 씁니다. 서버에 닿지 못하면 지금 시계를 계속 알려 줍니다.',
                'With the bundled DC, the DC sets the MOAVI host clock from these servers and serves it to desktops: sign-in (Kerberos), the engine and desktops share one clock. If the servers are away it keeps serving the clock as it is.')}</li>
              <li>{L('DC 상태가 \'시계 맞추기 실패\'면 DC 로그(docker compose logs vlab-directory)에 이유가 있습니다. 대개 docker-compose.yml의 vlab-directory에 cap_add: [SYS_TIME]이 없는 경우로, 새 compose 파일로 다시 시작하세요.',
                'DC state "Could not set the clock": the reason is in the DC log (docker compose logs vlab-directory). Usually vlab-directory lacks cap_add: [SYS_TIME] in docker-compose.yml: restart with the new compose file.')}</li>
              <li>{L('install.sh에서 정한 서버는 호스트의 시간 서비스(chrony 또는 systemd-timesyncd)에도 들어갑니다. 여기서 나중에 바꾸면 DC가 시계를 맞추지만, 호스트 서비스는 예전 서버를 봅니다. install.sh를 다시 실행하거나 호스트에도 같은 서버를 넣으세요.',
                'Servers given to install.sh also go to the host time service (chrony or systemd-timesyncd). Changed here later, the DC sets the clock but the host service still points at the old ones: run install.sh again or set the same servers on the host.')}</li>
              <li>{L('내장 DC를 안 쓰면 MOAVI 서버(호스트) 시계는 보여 주기만 합니다. 호스트도 같은 NTP 서버로 맞춰 두세요.',
                'Without the bundled DC the MOAVI host clock is only shown; point the host at the same servers.')}</li>
              <li>{L('내장 DC를 쓰면 데스크톱은 DC 주소를 받습니다(도메인 가입 Windows는 원래대로 DC를 따름). 안 쓰면 이 서버를 그대로 받습니다.',
                'With the bundled DC, desktops are given its address (domain-joined Windows follows its DC anyway); without it, these servers.')}</li>
              <li>{L('데스크톱은 켜져 있을 때 게스트 에이전트로 10분 안에 설정됩니다(Windows: w32tm, Linux: chrony 또는 systemd-timesyncd). 꺼져 있으면 켜진 뒤에 됩니다. 템플릿은 바꾸지 않습니다.',
                'Running desktops are set through the guest agent within 10 minutes (Windows: w32tm, Linux: chrony or systemd-timesyncd); stopped ones after they start. Templates are left alone.')}</li>
              <li>{L('Proxmox 노드는 오차만 보여 주고 바꾸지 않습니다. 노드도 같은 NTP 서버로 맞춰 두세요.',
                'Proxmox nodes are shown, never changed; point them at the same servers.')}</li>
              <li>{L(`오차가 ${warn}초를 넘거나 응답이 없으면 빨간색입니다. 노드 오차는 1초 단위입니다.`, `Red: more than ${warn} s off, or no answer. Node offsets are to the second.`)}</li>
            </ul>
          </HowTo>
        </SettingsSection>

        <SettingsSection id="clocks" title={L('시계 상태', 'Clocks')}
          desc={L('NTP 서버보다 빠르면 +, 느리면 - 입니다.', 'Plus: ahead of the NTP time; minus: behind.')}>
          {!on ? <p className="muted">{L('NTP 서버를 정하면 보입니다.', 'Shown once NTP servers are set.')}</p> : (
            <table className="table compact">
              <thead><tr><th>{L('대상', 'What')}</th><th>{L('상태', 'State')}</th><th>{L('오차', 'Offset')}</th></tr></thead>
              <tbody>
                {v.checks.map((c) => (
                  <tr key={`s-${c.host}`}>
                    <td>{L('NTP 서버', 'NTP server')} <code>{c.host}</code></td>
                    <td>{c.ok ? <span className="vt-st vt-st-running">{L('응답', 'Answers')} · stratum {c.stratum}</span>
                      : <span className="vt-st vt-st-error">{L('응답 없음', 'No answer')}</span>}</td>
                    <td>{c.ok ? <span className="muted">{L('지연', 'Delay')} {c.delay !== null ? `${(c.delay * 1000).toFixed(0)} ms` : '-'}</span>
                      : <span className="t-bad" style={{ fontWeight: 600 }}>{c.error}</span>}</td>
                  </tr>
                ))}
                {v.engine && (
                  <tr>
                    <td>{L('MOAVI 서버(호스트)', 'MOAVI server (host)')}</td>
                    <td>{v.engine.ok ? <span className="muted">{L('기준', 'Against')} <code>{v.engine.server}</code></span> : '-'}</td>
                    <td>{offset(v.engine.ok, v.engine.offset, v.engine.error)}</td>
                  </tr>
                )}
                {dc.on && (
                  <tr>
                    <td>{L('내장 DC', 'Bundled DC')} {dc.address && <code>{dc.address}</code>}</td>
                    <td>{dc.state === 'synced'
                      ? <span className="vt-st vt-st-running">{dcText.synced}{dc.source ? ` · ${dc.source}` : ''}</span>
                      : <span className="vt-st vt-st-error">{dcText[dc.state]}</span>}</td>
                    <td>{dc.offset !== null ? offset(true, dc.offset, '') : '-'}</td>
                  </tr>
                )}
                {v.nodes.map((n) => (
                  <tr key={`n-${n.cluster}-${n.node}`}>
                    <td>{L('노드', 'Node')} {n.node || '-'} <span className="muted">{n.cluster}</span></td>
                    <td>{n.ok ? <span className="muted">{L('보기만', 'Shown only')}</span> : <span className="vt-st vt-st-error">{L('확인 못 함', 'Not read')}</span>}</td>
                    <td>{offset(n.ok, n.offset, n.error)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SettingsSection>

        <SettingsSection id="desktops" title={L('데스크톱', 'Desktops')}
          desc={L('켜진 데스크톱에 차례로 적용합니다.', 'Applied to running desktops in turn.')}>
          {!on && !d.total ? <p className="muted">{L('NTP 서버를 정하면 적용합니다.', 'Applied once NTP servers are set.')}</p> : (
            <>
              <dl className="kv">
                <dt>{L('적용됨', 'Done')}</dt><dd>{d.done}</dd>
                <dt>{L('대기', 'Pending')}</dt><dd>{d.pending}{d.pending > 0 && <span className="muted"> · {L('꺼진 데스크톱은 켜진 뒤', 'stopped ones once they run')}</span>}</dd>
                <dt>{L('실패', 'Failed')}</dt><dd className={d.failed ? 't-bad' : undefined} style={d.failed ? { fontWeight: 600 } : undefined}>{d.failed}</dd>
              </dl>
              {v.failed.length > 0 && (
                <table className="table compact">
                  <thead><tr><th>{L('데스크톱', 'Desktop')}</th><th>{L('이유', 'Reason')}</th></tr></thead>
                  <tbody>
                    {v.failed.map((f) => (
                      <tr key={f.id}>
                        <td>{f.name} <span className="muted">{f.vmid}</span></td>
                        <td><span className="vt-st vt-st-error">{f.code}</span> {L(FAIL_KO[f.code] ?? f.detail, f.detail)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </SettingsSection>
      </SettingsShell>
    </form>
  );
}
