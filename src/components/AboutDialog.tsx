import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../api/admin';
import type { Summary } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { BRAND, ENGINE_NOTICE } from '../brand';
import { useI18n } from '../i18n';
import { useBranding, useSupportUrl } from '../branding';
import { BrandMark, BrandName } from './Brand';
import { fileSize } from './ReleaseNotes';
import type { UpdateNotice } from './useUpdateNotice';

export function AboutDialog({ open, onClose, update }: { open: boolean; onClose: () => void; update?: UpdateNotice | null }) {
  const { t, pick } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const { b } = useBranding();
  const support = useSupportUrl();
  const { isAdmin } = useAuth();
  const [versions, setVersions] = useState<Summary['versions'] | null>(null);
  // admins see the engine's version too (the summary call is theirs only)
  useEffect(() => {
    if (!open || !isAdmin || versions) return;
    adminApi.summary().then((s) => setVersions(s.versions)).catch(() => setVersions(null));
  }, [open, isAdmin, versions]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="dialog" onClose={onClose}>
      <div className="dialog-head">
        <BrandMark size={36} />
        <div>
          <div className="dialog-title"><BrandName /></div>
          <div className="muted">{pick(BRAND.tagline)}</div>
        </div>
      </div>
      <dl className="about-list">
        {update && <><dt>{pick({ ko: '업데이트', en: 'Updates' })}</dt><dd><UpdateLine u={update} onClose={onClose} /></dd></>}
        {!b.hideVersion && <><dt>{t('sum.console')}</dt><dd>{__APP_VERSION__}</dd></>}
        {!b.hideVersion && versions && <>
          <dt>{t('sum.engine')}</dt><dd>{versions.engine} · Desk API {versions.vlab_api}</dd>
          {versions.build && <><dt>{t('sum.build')}</dt><dd>{versions.build}</dd></>}
        </>}
        <dt>{t('sup.remote')}</dt><dd><a href={support} target="_blank" rel="noopener noreferrer">{pick({ ko: '지원 사이트 열기', en: 'Open the support site' })}</a></dd>
        {b.docsUrl && <><dt>{t('wl.docs')}</dt><dd><a href={b.docsUrl} target="_blank" rel="noreferrer">{pick({ ko: '문서 열기', en: 'Open the docs' })}</a></dd></>}
        <dt>{pick({ ko: '라이선스', en: 'Licence' })}</dt>
        <dd>
          {pick({ ko: '콘솔 · 엔진 AGPL-3.0, 전용 클라이언트(Windows · macOS · Android) MIT', en: 'Console and engine AGPL-3.0, client (Windows, macOS, Android) MIT' })}
          <br />
          <a href={BRAND.sources.console} target="_blank" rel="noreferrer">{pick({ ko: '콘솔 소스', en: 'Console source' })}</a>
          {' · '}
          <a href={BRAND.sources.client} target="_blank" rel="noreferrer">{pick({ ko: '클라이언트 소스', en: 'Client source' })}</a>
        </dd>
        <dt>{t('about.engine')}</dt>
        <dd>
          <span className="strong">Powered by <a href={ENGINE_NOTICE.homepage} target="_blank" rel="noreferrer">{ENGINE_NOTICE.name}</a></span>
          <br />
          {ENGINE_NOTICE.copyright} · {ENGINE_NOTICE.license}
          <br />
          <span className="muted">{t('about.engineText')}</span>
          <br />
          <a href={ENGINE_NOTICE.source} target="_blank" rel="noreferrer">{pick({ ko: '엔진 소스', en: 'Engine source' })}</a>
        </dd>
      </dl>
      <div className="muted small">{b.footerText || `© ${pick(BRAND.company)}`}</div>
      <div className="dialog-actions">
        <button type="button" className="btn" onClick={onClose}>{t('about.close')}</button>
      </div>
    </dialog>
  );
}

// the 업데이트 row: a newer server for an admin (to 설정 > 업데이트), a newer client for a user (its installer)
function UpdateLine({ u, onClose }: { u: UpdateNotice; onClose: () => void }) {
  const { pick } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  if (u.kind === 'admin') {
    const v = u.serverNew || u.consoleNew;
    return (
      <>
        {v ? <span className="chip chip-warn">{L(`새 버전 ${v}`, `New version ${v}`)}</span>
          : <span className="chip chip-ok">{u.airGap ? L('폐쇄망 모드 · 자동 확인 꺼짐', 'Air-gap mode, no check') : L('최신 버전', 'Up to date')}</span>}
        {u.clientLatest && <span className="muted small"> {L(`전용 클라이언트 ${u.clientLatest}`, `Client ${u.clientLatest}`)}</span>}
        <br />
        <Link to="/admin/settings/platform/updates" onClick={onClose}>{v ? L('바뀐 내용 · 업데이트 방법', "What's new and how to update") : L('업데이트 보기', 'Open Updates')}</Link>
      </>
    );
  }
  const c = u.client;
  const d = c.download;
  return (
    <>
      {c.update_available ? <span className="chip chip-warn">{L(`전용 클라이언트 ${c.latest_version} 나옴 (지금 ${c.version})`, `Client ${c.latest_version} is out (you have ${c.version})`)}</span>
        : c.version ? <span className="chip chip-ok">{L(`전용 클라이언트 ${c.version} 최신`, `Client ${c.version} is up to date`)}</span>
          : <span>{L(`전용 클라이언트 ${c.latest_version}`, `Client ${c.latest_version}`)}</span>}
      {d && <><br /><a href={d.url} target="_blank" rel="noopener noreferrer">{L('내려받기', 'Download')} <span className="muted small">{d.name}{d.size ? ` · ${fileSize(d.size)}` : ''}</span></a></>}
    </>
  );
}
