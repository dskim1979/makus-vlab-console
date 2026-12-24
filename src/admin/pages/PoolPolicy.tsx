import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../api/admin';
import type { Clipboard, Pool, PoolPolicy, UsbClass, UsbDevice, UsbMode } from '../../api/types';
import { USB_CLASSES } from '../../api/types';
import type { IconName } from '../../components/Icon';
import { SHARED_SCREEN_TYPES } from '../../api/types';
import { Dialog } from '../../components/Dialog';
import { HowTo } from '../../components/HowTo';
import { Icon } from '../../components/Icon';
import { useLoad } from '../../components/useLoad';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { storageApi } from '../../api/storage';
import type { PoolStorage } from '../../api/storage';
import { draftOf, StorageStep, storageBody, storageStepError, storageSummary } from './PoolStorage';
import type { StorageDraft } from './PoolStorage';
import { useL } from './OpsPages';
import { useFeatures } from '../../features';
import { directoryApi } from '../../api/directory';
import { nextApi } from '../../api/next';
import { SubjectListEditor } from './PoolGrants';
import { NetIsoStep, NetSegName, netIsoSummary } from './PoolNetIso';

// 데스크톱 풀 > (풀) > 정책: how the pool's desktops are reached and kept - a summary on the
// pool page and a wizard in six steps plus review. The engine applies it (pegaprox/vlab/policy.py; the
// shared storage step has a setting of its own, pegaprox/vlab/nas.py, saved with the policy).

const STEPS = ['conn', 'clip', 'usb', 'power', 'account', 'net', 'storage', 'review'] as const;
type Step = typeof STEPS[number];
const CLIPS: Clipboard[] = ['both', 'to_desktop', 'from_desktop', 'off'];

export function PoolPolicyPanel({ pool, onChanged }: { pool: Pool; onChanged: () => void }) {
  const { t } = useI18n();
  const policy = useLoad(useCallback(() => adminApi.poolPolicy(pool.id), [pool.id]), [pool.id]);
  const storage = useLoad(useCallback(() => storageApi.pool(pool.id).then((r) => r.storage), [pool.id]), [pool.id]);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <section className="panel policy-panel">
      <div className="panel-head">
        <span className="stat-icon"><Icon name="shield" size={18} /></span>
        <div>
          <h2 className="section-title">{t('pol.title')}</h2>
          {policy.state === 'ok' && <Summary p={policy.data.policy} storage={storage.state === 'ok' ? storage.data : null} />}
        </div>
        <div className="panel-actions">
          <button type="button" className="btn" disabled={policy.state !== 'ok' || storage.state !== 'ok'} onClick={() => setEditing(true)}>{t('pol.edit')}</button>
        </div>
      </div>
      {saved && <div className="alert info small" role="status">{t('pol.saved')}</div>}
      {editing && policy.state === 'ok' && storage.state === 'ok' && (
        <PolicyWizard pool={pool} initial={policy.data.policy} resetAllowed={policy.data.reset_allowed} storage={storage.data}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); setSaved(true); policy.reload(); storage.reload(); onChanged(); }} />
      )}
    </section>
  );
}

function Summary({ p, storage }: { p: PoolPolicy; storage: PoolStorage | null }) {
  const { t } = useI18n();
  const { L } = useL();
  const chips: string[] = [
    p.protocols.map((x) => (x === 'vnc' ? 'noVNC' : x.toUpperCase())).join(' · '),
    `${t('pol.s.clip')}: ${t(`pol.clip.${p.clipboard}` as MessageKey)}`,
    `USB: ${p.usb_redirect ? t('pol.on') : t('pol.offShort')}`,
  ];
  const usbRules = (p.usb_classes?.length ?? 0) + (p.usb_devices?.length ?? 0);
  if (p.usb_redirect && usbRules) chips.push(`${(p.usb_mode ?? 'deny') === 'allow' ? L('USB 허용 목록', 'USB allow list') : L('USB 차단 목록', 'USB block list')} ${usbRules}`);
  if (p.rdp_route === 'devices') chips.push(L('RDP: 장치 연결', 'RDP: devices'));
  if (p.client_drives) chips.push(L('내 PC 드라이브 연결', 'PC drives'));
  if (p.start_on_connect) chips.push(t('pol.startOnConnect'));
  if (p.idle_shutdown_min) chips.push(`${t('pol.idle')} ${p.idle_shutdown_min}${t('pol.min')}`);
  if (p.reset_on_logout) chips.push(t('pol.resetOnLogout'));
  if (!p.allow_power) chips.push(`${t('pol.s.power')}: ${t('pol.offShort')}`);
  if (p.screen_thumbnail === false) chips.push(`${L('화면 미리보기', 'Screen preview')}: ${t('pol.offShort')}`);
  if (p.max_session_hours) chips.push(`${t('pol.maxSession')} ${p.max_session_hours}${t('pol.hours')}`);
  if (p.defer_when_busy) chips.push(L(`작업 중이면 미루기 (최대 ${p.defer_max_hours}시간)`, `Wait while working (up to ${p.defer_max_hours} h)`));
  if (p.web_ide?.length) chips.push(`${L('웹 IDE', 'Web IDE')}: ${p.web_ide.map((k) => (k === 'jupyter' ? 'JupyterLab' : 'VS Code')).join(' · ')}`);
  if (storage?.enabled) chips.push(`${L('공유 저장소', 'Shared storage')}: ${storage.kind.toUpperCase()} ${storage.server}`);
  if (p.auto_domain_join === true) chips.push(L('자동 도메인 조인', 'Auto domain join'));
  if (p.net_isolation) chips.push(L('네트워크 격리', 'Network isolation'));
  if (p.desktop_sso) chips.push(L('Windows 자동 로그인', 'Windows auto sign-in'));
  return <div className="policy-chips">{chips.map((c) => <span key={c} className="chip">{c}</span>)}</div>;
}

// --- USB 정책 -----------------------------------------------------------------------------------
// which devices go over when USB is on: a block list (all but the checked) or an allow list (only those),
// by kind and by VID/PID. The engine turns it into the .vv's usb-filter and the .rdp's device lines.

const USB_KIND: Record<UsbClass, { icon: IconName; tone: string; ko: string; en: string }> = {
  storage: { icon: 'box', tone: 'blue', ko: '저장 장치', en: 'Storage' },
  printer: { icon: 'download', tone: 'violet', ko: '프린터', en: 'Printers' },
  smartcard: { icon: 'shield', tone: 'teal', ko: '스마트카드', en: 'Smart cards' },
  camera: { icon: 'spark', tone: 'pink', ko: '카메라', en: 'Cameras' },
  audio: { icon: 'support', tone: 'amber', ko: '오디오 · 마이크', en: 'Audio, microphone' },
  imaging: { icon: 'layers', tone: 'green', ko: '스캐너', en: 'Scanners' },
  serial: { icon: 'link', tone: 'slate', ko: '직렬 · 통신', en: 'Serial, modems' },
  wireless: { icon: 'globe', tone: 'sky', ko: '무선 · 블루투스', en: 'Wireless, Bluetooth' },
};

function usbSummary(p: PoolPolicy, L: (ko: string, en: string) => string): string {
  const kinds = (p.usb_classes ?? []).map((c) => L(USB_KIND[c].ko, USB_KIND[c].en));
  const devices = (p.usb_devices ?? []).map((d) => d.name || `${d.vid}:${d.pid}`);
  const list = [...kinds, ...devices];
  if ((p.usb_mode ?? 'deny') === 'allow') return `${L('허용 목록', 'Allow list')}: ${list.join(', ') || L('없음 — 아무것도 전달 안 함', 'none - nothing goes over')}`;
  return list.length ? `${L('차단', 'Blocked')}: ${list.join(', ')}` : L('모두 허용', 'Everything allowed');
}

const HEX4 = /^[0-9a-fA-F]{4}$/;

function UsbPolicy({ p, set }: { p: PoolPolicy; set: <K extends keyof PoolPolicy>(k: K, v: PoolPolicy[K]) => void }) {
  const { L } = useL();
  const mode: UsbMode = p.usb_mode ?? 'deny';
  const classes = p.usb_classes ?? [];
  const devices = p.usb_devices ?? [];
  const [draft, setDraft] = useState<UsbDevice>({ name: '', vid: '', pid: '' });
  const draftOk = HEX4.test(draft.vid) && HEX4.test(draft.pid);
  const dup = devices.some((d) => d.vid.toLowerCase() === draft.vid.toLowerCase() && d.pid.toLowerCase() === draft.pid.toLowerCase());
  function toggle(c: UsbClass) {
    set('usb_classes', classes.includes(c) ? classes.filter((x) => x !== c) : USB_CLASSES.filter((x) => x === c || classes.includes(x)));
  }
  function add() {
    if (!draftOk || dup || devices.length >= 50) return;
    set('usb_devices', [...devices, { name: draft.name.trim().slice(0, 40), vid: draft.vid.toLowerCase(), pid: draft.pid.toLowerCase() }]);
    setDraft({ name: '', vid: '', pid: '' });
  }
  return (
    <div className="usb-policy">
      <div className="usb-policy-head">
        <span className="field-label">{L('USB 정책', 'USB policy')}</span>
        <select value={mode} onChange={(e) => set('usb_mode', e.target.value as UsbMode)} aria-label={L('정책 방식', 'Policy mode')}>
          <option value="deny">{L('차단 목록', 'Block list')}</option>
          <option value="allow">{L('허용 목록', 'Allow list')}</option>
        </select>
        <small className="muted">{mode === 'deny'
          ? L('고른 종류와 장치만 막고 나머지는 전달합니다.', 'The checked kinds and devices stay on the PC; the rest go over.')
          : L('고른 종류와 장치만 전달합니다.', 'Only the checked kinds and devices go over.')}</small>
      </div>
      <div className="usb-kinds">
        {USB_CLASSES.map((c) => {
          const k = USB_KIND[c];
          const on = classes.includes(c);
          return (
            <label key={c} className={`usb-kind${on ? ' on' : ''} ${mode}`}>
              <span className={`usb-kind-icon tone-${k.tone}`}><Icon name={k.icon} size={16} /></span>
              <span className="usb-kind-name">{L(k.ko, k.en)}</span>
              <span className="switch">
                <input type="checkbox" role="switch" checked={on} onChange={() => toggle(c)} aria-label={L(k.ko, k.en)} />
                <span className="switch-track" aria-hidden="true" />
              </span>
            </label>
          );
        })}
      </div>
      <span className="field-label">{L('특정 장치 (VID · PID)', 'Specific devices (VID, PID)')}</span>
      {devices.length > 0 && (
        <ul className="usb-devices">
          {devices.map((d) => (
            <li key={`${d.vid}:${d.pid}`}>
              <span className="strong">{d.name || L('이름 없음', 'Unnamed')}</span>
              <code className="code">{d.vid}:{d.pid}</code>
              <button type="button" className="btn-ghost" onClick={() => set('usb_devices', devices.filter((x) => x !== d))}>{L('빼기', 'Remove')}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="usb-device-add">
        <input value={draft.name} maxLength={40} placeholder={L('이름 (예: 보안 USB)', 'Name (e.g. secure USB)')}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })} aria-label={L('장치 이름', 'Device name')} />
        <input value={draft.vid} maxLength={4} placeholder="VID" className="mono"
          onChange={(e) => setDraft({ ...draft, vid: e.target.value.trim() })} aria-label="VID" />
        <input value={draft.pid} maxLength={4} placeholder="PID" className="mono"
          onChange={(e) => setDraft({ ...draft, pid: e.target.value.trim() })} aria-label="PID" />
        <button type="button" className="btn" disabled={!draftOk || dup || devices.length >= 50} onClick={add}>{L('추가', 'Add')}</button>
      </div>
      {(draft.vid || draft.pid) && !draftOk && <small className="error-text">{L('VID · PID는 16진수 4자리입니다 (예: 046d).', 'VID and PID are 4 hex digits (e.g. 046d).')}</small>}
      {dup && <small className="error-text">{L('이미 있는 장치입니다.', 'Already in the list.')}</small>}
      <HowTo>
        <ul>
          <li>{L('SPICE는 종류와 장치 규칙을 그대로 지킵니다.', 'SPICE follows the kinds and devices exactly.')}</li>
          <li>{L('RDP(장치 연결 경로)는 허용 목록이면 정확히 지킵니다. 차단 목록에서는 스마트카드 · 카메라 · 마이크 · 프린터 · 저장 장치만 막을 수 있습니다.',
            'RDP (devices route) is exact with an allow list. A block list can hold back smart cards, cameras, the microphone, printers and storage only.')}</li>
          <li>{L('VID · PID는 Windows 장치 관리자 › 속성 › 하드웨어 ID에서 볼 수 있습니다.', 'VID and PID are in Windows Device Manager > Properties > Hardware Ids.')}</li>
          <li>{L('녹화 경로(보안 게이트웨이)는 USB를 전달하지 않습니다.', 'The recorded route (security gateway) carries no USB.')}</li>
        </ul>
      </HowTo>
    </div>
  );
}

function PolicyWizard({ pool, initial, resetAllowed, storage, onClose, onSaved }: {
  pool: Pool; initial: PoolPolicy; resetAllowed: boolean; storage: PoolStorage; onClose: () => void; onSaved: () => void;
}) {
  const { t } = useI18n();
  const { L } = useL();
  const { on } = useFeatures();
  const [p, setP] = useState<PoolPolicy>(initial);
  const [st, setSt] = useState<StorageDraft>(draftOf(storage));
  const setStorage = <K extends keyof StorageDraft>(k: K, v: StorageDraft[K]) => setSt((o) => ({ ...o, [k]: v }));
  const [step, setStep] = useState<Step>('conn');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setP(initial); }, [initial]);
  const set = <K extends keyof PoolPolicy>(k: K, v: PoolPolicy[K]) => setP((o) => ({ ...o, [k]: v }));
  const deps = useLoad(nextApi.departments);
  const i = STEPS.indexOf(step);
  const last = i === STEPS.length - 1;

  async function next() {
    setError(null);
    if (step === 'conn' && p.protocols.length === 0) { setError(t('pol.protocols')); return; }
    const why = step === 'storage' ? storageStepError(st, storage.has_password, L) : null;
    if (why) { setError(why); return; }
    if (!last) { setStep(STEPS[i + 1]); return; }
    setBusy(true);
    // the storage first: its checks are the stricter ones, so a refusal leaves both as they were
    try { await storageApi.save(pool.id, storageBody(st)); await adminApi.savePoolPolicy(pool.id, p); onSaved(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  const toggleProto = (x: 'vnc' | 'spice' | 'rdp') =>
    set('protocols', p.protocols.includes(x) ? p.protocols.filter((y) => y !== x) : (['vnc', 'spice', 'rdp'] as const).filter((y) => y === x || p.protocols.includes(y)));

  return (
    <Dialog open wide title={`${t('pol.title')} · ${pool.name}`} onClose={onClose} onSubmit={next}
      submitLabel={last ? t('common.save') : t('pol.next')} busy={busy} error={error}
      extra={i > 0 ? <button type="button" className="btn-ghost" onClick={() => setStep(STEPS[i - 1])}>← {t('pol.back')}</button> : null}>
      <ol className="stepper" aria-label={t('pol.step').replace('{n}', String(i + 1)).replace('{total}', String(STEPS.length))}>
        {STEPS.map((s, k) => (
          <li key={s} className={k < i ? 'done' : k === i ? 'on' : ''}>
            <button type="button" onClick={() => setStep(s)} aria-current={k === i ? 'step' : undefined}>
              <span className="stepper-n">{k < i ? '✓' : k + 1}</span>{s === 'storage' ? L('공유 저장소', 'Shared storage') : s === 'net' ? L('네트워크 격리', 'Network isolation') : t(`pol.s.${s}` as MessageKey)}
            </button>
          </li>
        ))}
      </ol>

      {step === 'conn' && (
        <div className="wiz-body">
          <span className="field-label">{t('pol.protocols')}</span>
          <div className="mode-cards mode-cards-2">
            {(['rdp', 'spice', 'vnc'] as const).map((x) => (
              <label key={x} className={`mode-card${p.protocols.includes(x) ? ' on' : ''}`}>
                <input type="checkbox" checked={p.protocols.includes(x)} onChange={() => toggleProto(x)} aria-label={t(`pol.${x}` as MessageKey)} />
                <span className="strong">{t(`pol.${x}` as MessageKey)}</span>
                <span className="muted small">{t(`pol.${x}Hint` as MessageKey)}</span>
              </label>
            ))}
          </div>
          <label className="check"><input type="checkbox" checked={p.rdp_tune ?? true} disabled={!p.protocols.includes('rdp')}
            onChange={(e) => set('rdp_tune', e.target.checked)} />
            <span>{L('Windows 데스크톱 RDP 자동 준비 (첫 접속 때 원격 데스크톱 · 방화벽 · H.264 설정)',
              'Prepare Windows desktops for RDP (Remote Desktop, firewall, H.264 at the first connect)')}</span></label>
          <HowTo><ul>
            <li>{L('Linux 데스크톱은 xrdp(또는 gnome-remote-desktop)가 있을 때만 RDP로 열고, 없으면 SPICE · VNC로 엽니다.', 'A Linux desktop opens with RDP only when it runs xrdp (or gnome-remote-desktop); otherwise SPICE or VNC.')}</li>
            <li>{L('AD가 있으면 도메인 사용자를 GPO로 원격 데스크톱 사용자 그룹에 넣으세요.', 'With AD put the domain users in Remote Desktop Users by GPO.')}</li>
          </ul></HowTo>
          <label className="check"><input type="checkbox" checked={p.spice_fullscreen} disabled={!p.protocols.includes('spice')}
            onChange={(e) => set('spice_fullscreen', e.target.checked)} /><span>{t('pol.fullscreen')}</span></label>
          <span className="field-label">{L('웹 IDE (브라우저)', 'Web IDE (browser)')}</span>
          <div className="mode-cards mode-cards-2">
            {(['jupyter', 'vscode'] as const).map((k) => {
              const on = (p.web_ide ?? []).includes(k);
              return (
                <label key={k} className={`mode-card${on ? ' on' : ''}`}>
                  <input type="checkbox" checked={on} aria-label={k === 'jupyter' ? 'JupyterLab' : 'VS Code'}
                    onChange={() => set('web_ide', (['jupyter', 'vscode'] as const).filter((x) => (x === k ? !on : (p.web_ide ?? []).includes(x))))} />
                  <span className="strong">{k === 'jupyter' ? 'JupyterLab' : 'VS Code (code-server)'}</span>
                  <span className="muted small">{k === 'jupyter' ? L('노트북 · 터미널. 사용자 계정으로, 홈 또는 스크래치 폴더에서', 'Notebooks and a terminal, as the user, in home or scratch')
                    : L('브라우저 VS Code. Jupyter 인증 뒤에서 열림 (jupyter-vscode-proxy)', 'VS Code in the browser, behind the Jupyter sign-in (jupyter-vscode-proxy)')}</span>
                </label>
              );
            })}
          </div>
          {(p.web_ide ?? []).length > 0 && (
            <label>
              <span>{L('쓰지 않으면 끄기', 'End when unused for')}</span>
              <span className="with-unit">
                <input type="number" min={10} max={10080} value={p.web_ide_idle_min ?? 240}
                  onChange={(e) => set('web_ide_idle_min', Math.max(10, Math.min(10080, Number(e.target.value) || 240)))} />
                <span className="muted small">{t('pol.min')}</span>
              </span>
              <small className="muted">{L('템플릿에 JupyterLab(과 code-server)이 있어야 합니다.',
                'The template needs JupyterLab (and code-server).')}</small>
            </label>
          )}
          <span className="field-label">{L('SSH 접속 (Linux 데스크톱)', 'SSH access (Linux desktops)')}</span>
          <label className="check"><input type="checkbox" checked={!!p.browser_ssh} onChange={(e) => set('browser_ssh', e.target.checked)} />
            <span>{L('브라우저 SSH 터미널 (내장 Guacamole, 포털에서 열기)', 'Browser SSH terminal (bundled Guacamole, open from the portal)')}</span></label>
          <label className="check"><input type="checkbox" checked={!!p.researcher_ssh} onChange={(e) => set('researcher_ssh', e.target.checked)} />
            <span>{L('연구자 네이티브 SSH — 자기 도구(PuTTY · scp · WinSCP · VS Code Remote-SSH)로 보안 게이트웨이 경유 접속',
              'Researcher native SSH - own tools (PuTTY, scp, WinSCP, VS Code Remote-SSH) through Warpgate')}</span></label>
          {(p.browser_ssh || p.researcher_ssh) && (
            <label>
              <span>{L('파일 전송 (SFTP/scp)', 'File transfer (SFTP/scp)')}</span>
              <select value={p.ssh_files ?? 'off'} onChange={(e) => set('ssh_files', e.target.value as 'off' | 'down' | 'up' | 'both')}>
                <option value="off">{L('없음', 'None')}</option>
                <option value="down">{L('내려받기만', 'Download only')}</option>
                <option value="up">{L('올리기만', 'Upload only')}</option>
                <option value="both">{L('양방향', 'Both')}</option>
              </select>
              <small className="muted">{L('연구자 네이티브 SSH는 셸을 주므로 유출을 완전히 막지 못합니다. 엄격한 풀은 이 기능을 끄고 브라우저 터미널만 허용하세요. 전송은 보안 게이트웨이가 기록합니다.',
                'Native SSH gives a shell and cannot fully prevent exfiltration. For strict pools, turn it off and allow only the browser terminal. Transfers are recorded by Warpgate.')}</small>
            </label>
          )}
          <span className="field-label">{L('포털 파일 전송', 'Portal file transfer')}</span>
          <label>
            <span>{L('내 데스크톱 MOAVI 폴더로', "To the desktop's MOAVI folder")}</span>
            <select value={p.desktop_files ?? 'off'} onChange={(e) => set('desktop_files', e.target.value as 'off' | 'up' | 'down' | 'both')}>
              <option value="off">{L('없음', 'None')}</option>
              <option value="up">{L('올리기만', 'Upload only')}</option>
              <option value="down">{L('내려받기만', 'Download only')}</option>
              <option value="both">{L('양방향', 'Both')}</option>
            </select>
            <small className="muted">{L('포털의 \'파일\'에서 게스트 에이전트로 주고받습니다. 전송은 모두 기록됩니다.', "Through the guest agent from the portal's Files; every transfer is logged.")}</small>
          </label>
          {(p.desktop_files ?? 'off') !== 'off' && (
            <div className="form-row form-row-even">
              <label><span>{L('파일 하나 최대 (MB)', 'Largest file (MB)')}</span>
                <input type="number" min={1} max={10240} value={p.desktop_files_max_mb ?? 500} onChange={(e) => set('desktop_files_max_mb', Number(e.target.value) || 1)} /></label>
              <label><span>{L('하루 한도 (MB, 0 = 없음)', 'Per day (MB, 0 = none)')}</span>
                <input type="number" min={0} max={1048576} value={p.desktop_files_day_mb ?? 0} onChange={(e) => set('desktop_files_day_mb', Number(e.target.value) || 0)} /></label>
            </div>
          )}
        </div>
      )}

      {step === 'clip' && (
        <div className="wiz-body">
          <span className="field-label">{t('pol.clipboard')}</span>
          <div className="mode-cards mode-cards-2" role="radiogroup" aria-label={t('pol.clipboard')}>
            {CLIPS.map((c) => (
              <label key={c} className={`mode-card${p.clipboard === c ? ' on' : ''}`}>
                <input type="radio" name="clip" checked={p.clipboard === c} onChange={() => set('clipboard', c)} aria-label={t(`pol.clip.${c}` as MessageKey)} />
                <span className="strong">{t(`pol.clip.${c}` as MessageKey)}</span>
                <span className="muted small">{t(`pol.clip.${c}Hint` as MessageKey)}</span>
              </label>
            ))}
          </div>
          <small className="muted">{t('pol.clipNote')}</small>
        </div>
      )}

      {step === 'usb' && (
        <div className="wiz-body">
          <label className="check"><input type="checkbox" checked={p.usb_redirect} onChange={(e) => set('usb_redirect', e.target.checked)} />
            <span className="strong">{t('pol.usbRedirect')}</span></label>
          <small className="muted hint-indent">{t('pol.usbRedirectHint')}</small>
          <label className="check"><input type="checkbox" checked={p.usb_autoshare} disabled={!p.usb_redirect}
            onChange={(e) => set('usb_autoshare', e.target.checked)} /><span>{t('pol.usbAuto')}</span></label>
          {p.usb_redirect && <UsbPolicy p={p} set={set} />}
          {on('fpga') && <div className="callout"><Icon name="info" size={18} /><p>{t('pol.usbNote')}</p></div>}
          <span className="field-label">{L('RDP 파일 (Windows 원격 데스크톱 · 전용 앱)', 'RDP file (Remote Desktop app, MOAVI Desk client)')}</span>
          <div className="mode-cards mode-cards-2" role="radiogroup" aria-label={L('RDP 파일 경로', 'RDP file route')}>
            {([['record', L('녹화', 'Recorded'), L('보안 게이트웨이가 녹화합니다. 드라이브·프린터·USB는 연결되지 않습니다.', 'The security gateway records it. No drives, printers or USB.')],
              ['devices', L('장치 연결', 'Devices'), L('내 PC의 드라이브·프린터·USB를 씁니다. 녹화하지 않습니다.', 'Drives, printers and USB of the PC work. Not recorded.')]] as const).map(([v, title, hint]) => (
              <label key={v} className={`mode-card${(p.rdp_route ?? 'record') === v ? ' on' : ''}`}>
                <input type="radio" name="rdp-route" checked={(p.rdp_route ?? 'record') === v} onChange={() => set('rdp_route', v)} />
                <span className="strong">{title}</span><span className="muted small">{hint}</span>
              </label>
            ))}
          </div>
          {(p.rdp_route ?? 'record') === 'devices' && <small className="muted">{L('USB는 위 "USB 장치 연결 허용"을 따릅니다. 브라우저 RDP는 그대로 보안 게이트웨이로 녹화됩니다.',
            'USB follows "Allow USB redirection" above. Browser RDP stays recorded through the security gateway.')}</small>}
          {(p.rdp_route ?? 'record') !== 'devices' && (
            <>
              <span className="field-label">{L('장치 연결 허용 대상', 'Device route for')}</span>
              <small className="muted">{L('이 사람·부서·그룹은 이 풀에서도 장치 연결 경로로 접속합니다. 사용자 화면에는 표시되지 않습니다.',
                'These people, departments and groups connect over the devices route in this pool. Nothing tells the user.')}</small>
              <SubjectListEditor list={p.device_route_for ?? []} onChange={(l) => set('device_route_for', l.map((g) => ({ ...g, include_children: !!g.include_children })))}
                deps={deps.state === 'ok' ? deps.data : []} empty={L('없음 — 모두 보안 게이트웨이 경로로 접속합니다.', 'Nobody - everyone takes the security gateway route.')} />
            </>
          )}
          <label className="check"><input type="checkbox" checked={!!p.client_drives} onChange={(e) => set('client_drives', e.target.checked)} />
            <span className="strong">{L('내 PC 드라이브 연결 허용', 'Allow the PC\'s drives')}</span></label>
          <small className="muted hint-indent">{L('켜면 PC의 드라이브 · USB 메모리로 파일을 옮길 수 있습니다.',
            'On, files can move through PC drives and USB sticks.')}</small>
          <label className="check"><input type="checkbox" checked={p.client_printers ?? true} onChange={(e) => set('client_printers', e.target.checked)} />
            <span className="strong">{L('내 PC 프린터로 인쇄', 'Print to the PC\'s printers')}</span></label>
          <small className="muted hint-indent">{L('브라우저 RDP는 PDF로 내려받아 인쇄합니다.', 'Browser RDP prints to a PDF the browser downloads.')}</small>
        </div>
      )}

      {step === 'power' && (
        <div className="wiz-body">
          <label className="check"><input type="checkbox" checked={p.start_on_connect} onChange={(e) => set('start_on_connect', e.target.checked)} />
            <span>{t('pol.startOnConnect')}</span></label>
          <AutoJoinSwitch value={p.auto_domain_join ?? null} onChange={(v) => set('auto_domain_join', v)} />
          <label className="check"><input type="checkbox" checked={!!p.desktop_sso} onChange={(e) => set('desktop_sso', e.target.checked)} />
            <span className="strong">{L('Windows 자동 로그인', 'Windows auto sign-in')}</span></label>
          <small className="muted hint-indent">{L('포털 로그인으로 바로 바탕 화면. 모듈은 자동 설치됩니다.',
            'Portal sign-in goes straight to the desktop. The module installs by itself.')}</small>
          {p.desktop_sso && <small className="hint-indent" style={{ color: "var(--warn)" }}>{L('Windows의 LSA 보호를 끄고 데스크톱을 재부팅합니다(도메인 조인 때, 또는 아무도 접속하지 않았을 때).',
            'Turns Windows LSA protection off and restarts the desktop (at the domain join, or when nobody is signed in).')}</small>}
          <label>
            <span>{t('pol.idle')}</span>
            <span className="with-unit">
              <input type="number" min={0} max={10080} value={p.idle_shutdown_min}
                onChange={(e) => set('idle_shutdown_min', Math.max(0, Math.min(10080, Number(e.target.value) || 0)))} />
              <span className="muted small">{t('pol.min')}</span>
            </span>
            <small className="muted">{t('pol.idleHint')}</small>
          </label>
          <label className="check"><input type="checkbox" checked={p.reset_on_logout} disabled={!resetAllowed}
            onChange={(e) => set('reset_on_logout', e.target.checked)} /><span>{t('pol.resetOnLogout')}</span></label>
          {!resetAllowed && <small className="muted hint-indent">{t('pol.resetOnlyFor')}</small>}
          <BusyFields p={p} set={set} />
        </div>
      )}

      {step === 'account' && (
        <div className="wiz-body">
          <label className="check"><input type="checkbox" checked={p.allow_power} onChange={(e) => set('allow_power', e.target.checked)} />
            <span>{t('pol.allowPower')}</span></label>
          <label className="check"><input type="checkbox" checked={p.screen_thumbnail !== false} onChange={(e) => set('screen_thumbnail', e.target.checked)} />
            <span>{L('포털 카드에 화면 미리보기', 'Screen preview on the portal card')}</span></label>
          <small className="muted hint-indent">{SHARED_SCREEN_TYPES.includes(pool.type)
            ? L('공유 풀은 기본으로 꺼짐 — 켜도 지금 쓰는 사용자만 봅니다.', 'Off by default in shared pools - when on, only the user on it sees it.')
            : L('VM 콘솔 화면입니다 — RDP로 쓰는 Windows는 잠금 화면이 보입니다.', "The VM's console - a Windows desktop used over RDP shows its lock screen.")}</small>
          <label>
            <span>{t('pol.maxSession')}</span>
            <span className="with-unit">
              <input type="number" min={0} max={720} value={p.max_session_hours}
                onChange={(e) => set('max_session_hours', Math.max(0, Math.min(720, Number(e.target.value) || 0)))} />
              <span className="muted small">{t('pol.hours')}</span>
            </span>
            <small className="muted">{t('pol.maxSessionHint')}</small>
          </label>
        </div>
      )}

      {step === 'net' && <NetIsoStep pool={pool} p={p} set={set} />}

      {step === 'storage' && <StorageStep s={st} set={setStorage} hasPassword={storage.has_password} />}

      {step === 'review' && (
        <div className="wiz-body">
          <dl className="review-list">
            <dt>{t('pol.s.conn')}</dt><dd>{p.protocols.map((x) => t(`pol.${x}` as MessageKey)).join(', ')}{p.spice_fullscreen ? ` · ${t('pol.fullscreen')}` : ''}</dd>
            <dt>{L('웹 IDE', 'Web IDE')}</dt><dd>{(p.web_ide ?? []).length ? `${p.web_ide.map((k) => (k === 'jupyter' ? 'JupyterLab' : 'VS Code')).join(', ')} · ${L(`유휴 ${p.web_ide_idle_min}분 뒤 끔`, `ends after ${p.web_ide_idle_min} min unused`)}` : t('pol.offShort')}</dd>
            <dt>{t('pol.s.clip')}</dt><dd>{t(`pol.clip.${p.clipboard}` as MessageKey)}</dd>
            <dt>{t('pol.s.usb')}</dt><dd>{p.usb_redirect ? `${t('pol.on')}${p.usb_autoshare ? ` · ${t('pol.usbAuto')}` : ''}` : t('pol.offShort')}</dd>
            {p.usb_redirect && <><dt>{L('USB 정책', 'USB policy')}</dt><dd>{usbSummary(p, L)}</dd></>}
            <dt>{L('RDP 파일 경로', 'RDP file route')}</dt><dd>{(p.rdp_route ?? 'record') === 'devices' ? L('장치 연결 (녹화 안 함)', 'Devices (not recorded)') : L('녹화 (보안 게이트웨이)', 'Recorded (security gateway)')}</dd>
            <dt>{L('RDP 드라이브 · 프린터', 'RDP drives, printers')}</dt><dd>{`${L('내 PC 드라이브', 'PC drives')} ${p.client_drives ? t('pol.on') : t('pol.offShort')} · ${L('프린터', 'printers')} ${(p.client_printers ?? true) ? t('pol.on') : t('pol.offShort')}`}</dd>
            <dt>{t('pol.s.power')}</dt><dd>{[p.start_on_connect && t('pol.startOnConnect'),
              p.idle_shutdown_min ? `${t('pol.idle')} ${p.idle_shutdown_min}${t('pol.min')}` : '',
              p.reset_on_logout && t('pol.resetOnLogout')].filter(Boolean).join(' · ') || t('pol.none')}</dd>
            <dt>{L('장시간 작업 보호', 'Long jobs')}</dt><dd>{p.defer_when_busy
              ? L(`작업 중이면 미루기 · GPU/NPU ${p.busy_gpu_pct}% 이상${p.busy_cpu_pct ? ` 또는 CPU ${p.busy_cpu_pct}% 이상` : ''} · 최대 ${p.defer_max_hours}시간`,
                `Wait while working · GPU/NPU ${p.busy_gpu_pct}%+${p.busy_cpu_pct ? ` or CPU ${p.busy_cpu_pct}%+` : ''} · up to ${p.defer_max_hours} h`)
              : L('끔 — 정해진 때 바로 끄거나 초기화', 'Off - shut down or reset on time')}</dd>
            <dt>{t('pol.s.account')}</dt><dd>{p.allow_power ? t('pol.allowPower') : `${t('pol.s.power')}: ${t('pol.offShort')}`}
              {p.max_session_hours ? ` · ${t('pol.maxSession')} ${p.max_session_hours}${t('pol.hours')}` : ''}
              {` · ${L('화면 미리보기', 'Screen preview')} ${p.screen_thumbnail !== false ? t('pol.on') : t('pol.offShort')}`}</dd>
            <dt>{L('네트워크 (망)', 'Network')}</dt><dd><NetSegName pool={pool} id={p.net_segment ?? ''} /></dd>
            <dt>{L('네트워크 격리', 'Network isolation')}</dt><dd>{netIsoSummary(p, L)}</dd>
            <dt>{L('공유 저장소', 'Shared storage')}</dt><dd>{storageSummary({ ...st, has_password: storage.has_password }, L)}
              {st.enabled ? ` · ${st.kind === 'smb' || st.create_by === 'user' ? L('폴더는 사용자 본인이 만듦', 'folders made by the user') : L('폴더는 엔진이 만듦', 'folders made by the engine')}` : ''}</dd>
          </dl>
        </div>
      )}
    </Dialog>
  );
}

// 장시간 작업 보호: before the idle shutdown, the session limit, a LAB / booking clean-up or a scheduled stop, the
// engine asks whether the desktop is working (pegaprox/api/vlab_work.py) and puts the step off while it is
function BusyFields({ p, set }: { p: PoolPolicy; set: <K extends keyof PoolPolicy>(k: K, v: PoolPolicy[K]) => void }) {
  const { L } = useL();
  const num = (k: 'busy_gpu_pct' | 'busy_cpu_pct' | 'defer_max_hours', lo: number, hi: number) => (e: React.ChangeEvent<HTMLInputElement>) =>
    set(k, Math.max(lo, Math.min(hi, Math.round(Number(e.target.value) || lo))));
  return (
    <fieldset className="plain busy-fields">
      <legend>{L('장시간 작업 보호', 'Long jobs')}</legend>
      <label className="check"><input type="checkbox" checked={p.defer_when_busy} onChange={(e) => set('defer_when_busy', e.target.checked)} />
        <span className="strong">{L('작업 중이면 미루기', 'Wait while the desktop is working')}</span></label>
      <small className="muted hint-indent">{L('작업 중인 데스크톱은 자동으로 끄거나 초기화하지 않고 미룹니다.',
        'A working desktop is not stopped or reset automatically; the step waits.')}</small>
      <HowTo><ul>
        <li>{L('대상: 미사용 자동 종료 · 최대 접속 시간 · LAB 수업/예약 정리 · 예약 작업', 'Applies to idle shutdown, session limit, LAB class / booking clean-up and scheduled actions.')}</li>
        <li>{L('GPU/NPU 사용률 · CPU 부하 · 빌드 작업 · 사용자의 "작업 중"을 봅니다.', 'Checks GPU/NPU use, CPU load, build jobs and the user’s "Working" switch.')}</li>
        <li>{L('미루면 사용자와 관리자에게 알립니다.', 'The user and admins are told.')}</li>
      </ul></HowTo>
      <div className="form-row form-row-even">
        <label><span>{L('GPU/NPU 사용률 기준', 'GPU/NPU use from')}</span>
          <span className="with-unit"><input type="number" min={1} max={100} value={p.busy_gpu_pct} disabled={!p.defer_when_busy} onChange={num('busy_gpu_pct', 1, 100)} /><span className="muted small">%</span></span></label>
        <label><span>{L('CPU 부하 기준 (0 = 안 봄)', 'CPU load from (0 = ignore)')}</span>
          <span className="with-unit"><input type="number" min={0} max={100} value={p.busy_cpu_pct} disabled={!p.defer_when_busy} onChange={num('busy_cpu_pct', 0, 100)} /><span className="muted small">%</span></span></label>
        <label><span>{L('최대 연장', 'Longest wait')}</span>
          <span className="with-unit"><input type="number" min={1} max={168} value={p.defer_max_hours} disabled={!p.defer_when_busy} onChange={num('defer_max_hours', 1, 168)} /><span className="muted small">{L('시간', 'h')}</span></span></label>
      </div>
    </fieldset>
  );
}

// 자동 도메인 조인: only while the bundled directory is on; unset follows it (on)
function AutoJoinSwitch({ value, onChange }: { value: boolean | null; onChange: (v: boolean) => void }) {
  const { L } = useL();
  const [dir, setDir] = useState<{ enabled: boolean; active: boolean } | null>(null);
  useEffect(() => { directoryApi.get().then((d) => setDir({ enabled: d.enabled, active: d.active })).catch(() => setDir(null)); }, []);
  if (!dir?.enabled) return null;
  return (
    <label className="check"><input type="checkbox" checked={value ?? dir.active} disabled={!dir.active} onChange={(e) => onChange(e.target.checked)} />
      <span>{L('자동 도메인 조인', 'Auto domain join')}</span>
      <small className="muted hint-indent">{L('새 · 복제 · 초기화된 데스크톱이 스스로 도메인에 들어갑니다', 'New, cloned and reset desktops join by themselves')}</small></label>
  );
}
