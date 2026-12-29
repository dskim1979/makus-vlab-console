import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { Icon } from './Icon';

export function ListTools({ count, total, reload }: { count?: number; total?: number; reload: () => void }) {
  const { t, pick } = useI18n();
  return (
    <span className="list-tools">
      {count != null && <span aria-live="polite">{total != null && count !== total
        ? pick({ ko: `${count} / 전체 ${total}`, en: `${count} of ${total}` })
        : pick({ ko: `총 ${count}`, en: `${count} total` })}</span>}
      <button type="button" className="btn vt-icon-btn" onClick={reload} title={t('common.refresh')} aria-label={t('common.refresh')}>
        <Icon name="refresh" size={16} />
      </button>
    </span>
  );
}

// Keep server-side filters and pagination. An explicit refresh supersedes pending typing.
export function useLiveSearch<T>(apply: (value: T) => void) {
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (value: T, immediate = false) => {
    window.clearTimeout(timer.current);
    if (immediate) apply(value);
    else timer.current = window.setTimeout(() => apply(value), 400);
  };
}
