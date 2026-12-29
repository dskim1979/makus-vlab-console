import { ListTools } from '../../components/ListTools';
import { PageActions } from '../../components/PageHead';
import { adminApi } from '../../api/admin';
import { LoadState } from '../../components/LoadState';
import { useLoad } from '../../components/useLoad';
import { Breakdown, StatTiles } from '../SummaryTiles';

// 운영 > 시스템 요약: the headline numbers, desktops by state, pools by type, versions.
export function SummaryPage() {
  const summary = useLoad(adminApi.summary);
  return (
    <>
      <PageActions><ListTools reload={summary.reload} /></PageActions>
      <LoadState value={summary} retry={summary.reload}>
        {(s) => (
          <>
            <StatTiles s={s} />
            <Breakdown s={s} />
          </>
        )}
      </LoadState>
    </>
  );
}
