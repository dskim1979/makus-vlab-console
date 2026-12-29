import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../../api/admin';
import type { AuditQuery } from '../../api/types';
import { ListTools, useLiveSearch } from '../../components/ListTools';
import { LoadState } from '../../components/LoadState';
import { useLoad } from '../../components/useLoad';
import { useI18n } from '../../i18n';

const PAGE = 50;

// 운영 > 작업 기록(감사): the engine's audit log, vLAB's own entries by default.
export function AuditPage() {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const q0 = params.get('q') || undefined;   // e.g. a pool page's 전체 보기
  const [draft, setDraft] = useState<AuditQuery>({ vlab_only: true, q: q0 });
  const [query, setQuery] = useState<AuditQuery>({ vlab_only: true, offset: 0, limit: PAGE, q: q0 });
  // the engine compares the to-date with the entry's full timestamp: a bare date would leave its own day out
  const log = useLoad(useCallback(() => adminApi.audit(query.date_to ? { ...query, date_to: `${query.date_to}T23:59:59.999999` } : query), [query]), [query]);

  const fmt = (iso: string) => new Date(iso).toLocaleString(lang === 'ko' ? 'ko-KR' : 'en-US',
    { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const search = useLiveSearch((next: AuditQuery) => setQuery({ ...next, offset: 0, limit: PAGE }));
  const pending = draft.q !== query.q || draft.user !== query.user || draft.date_from !== query.date_from
    || draft.date_to !== query.date_to || draft.vlab_only !== query.vlab_only;
  function update(next: AuditQuery, immediate = false) {
    setDraft(next);
    search(next, immediate);
  }

  return (
    <section className="list-card">
      <div className="vt-row list-bar">
        <input className="vt-search" aria-label={t('common.search')} type="search" placeholder={t('common.search')} value={draft.q ?? ''} onChange={(e) => update({ ...draft, q: e.target.value })} />
        <input aria-label={t('audit.user')} placeholder={t('audit.user')} value={draft.user ?? ''} onChange={(e) => update({ ...draft, user: e.target.value })} />
        <label className="check-inline"><span>{t('audit.from')}</span>
          <input type="date" value={draft.date_from ?? ''} onChange={(e) => update({ ...draft, date_from: e.target.value })} /></label>
        <label className="check-inline"><span>{t('audit.to')}</span>
          <input type="date" value={draft.date_to ?? ''} onChange={(e) => update({ ...draft, date_to: e.target.value })} /></label>
        <label className="check-inline">
          <input type="checkbox" checked={!!draft.vlab_only}
            onChange={(e) => update({ ...draft, vlab_only: e.target.checked }, true)} />
          <span>{t('audit.vlabOnly')}</span>
        </label>
        <ListTools count={log.state === 'ok' ? log.data.total : undefined} reload={() => pending ? search(draft, true) : log.reload()} />
      </div>

      <LoadState value={log} retry={log.reload}>
        {(page) => page.entries.length === 0 ? <div className="empty"><p>{t('audit.empty')}</p></div> : (
          <>
            <div className="table-scroll"><table className="table">
              <thead>
                <tr><th>{t('audit.time')}</th><th>{t('audit.user')}</th><th>{t('audit.action')}</th><th>{t('audit.details')}</th><th>{t('audit.ip')}</th></tr>
              </thead>
              <tbody>
                {page.entries.map((e) => (
                  <tr key={e.id}>
                    <td className="nowrap">{fmt(e.timestamp)}</td>
                    <td className="strong">{e.user}</td>
                    <td><code className="code">{e.action}</code></td>
                    <td className="small audit-details">{e.details}</td>
                    <td className="muted small">{e.ip_address}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <div className="pager">
              <span className="muted small">
                {t('audit.range').replace('{a}', String(page.offset + 1)).replace('{b}', String(page.offset + page.entries.length))
                  .replace('{n}', String(page.total))}
              </span>
              <button type="button" className="btn" disabled={pending || page.offset === 0}
                onClick={() => setQuery({ ...query, offset: Math.max(0, page.offset - PAGE) })}>{t('audit.prev')}</button>
              <button type="button" className="btn" disabled={pending || !page.has_more}
                onClick={() => setQuery({ ...query, offset: page.offset + PAGE })}>{t('audit.next')}</button>
            </div>
          </>
        )}
      </LoadState>
    </section>
  );
}
