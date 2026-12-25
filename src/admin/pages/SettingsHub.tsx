import { NavLink, Navigate } from 'react-router-dom';
import { useI18n } from '../../i18n';
import type { MessageKey } from '../../i18n/messages';
import { AccountSettingsPage } from './AccountSettingsPage';
import { BrandingPage } from './BrandingPage';
import { DirectoryPage } from './DirectoryPage';
import { NoticesPage } from './NoticesPage';
import { ServerPairPage } from './OpsPages';
import { SettingsPage } from './SettingsPage';
import { ClientSettingsPage } from './NextPages';
import { SupportPage } from './SupportPage';
import { FeaturesPage } from './FeaturesPage';
import { WarpgatePage } from './WarpgatePage';
import { McpPage } from './McpPage';
import { UpdatesPage } from './UpdatesPage';
import { InstallInfoPage } from './InstallInfoPage';
import { NtpPage } from './NtpPage';
import { useFeatures } from '../../features';

// 운영 > 플랫폼 설정: everything that sets how the platform behaves, in one place -
// 일반 (sign-in, passwords, audit, mail), 도메인 (AD/LDAP sign-in), 화이트라벨 (the look) and
// 클라이언트 (the Windows client's version and download), 공지 (the bars on top of every screen) and
// 서버 이중화 (MOAVI Desk's own active and standby servers) and 지원 (the support bundle for a period),
// 계정 · 약관 (account expiry, the address in mails, terms of use and privacy with the consents),
// MCP 연동 (AI clients that manage VMs: tokens and client setup), 업데이트 (server and client releases,
// the users' client versions, the minimum client version), 설치 정보 (address, ports, bundled domain: shown only),
// 시간 동기화 (the NTP servers the bundled DC and the desktops follow, and each clock's offset).
const TABS: { id: string; key: MessageKey }[] = [
  { id: 'general', key: 'hub.general' }, { id: 'features', key: 'hub.features' }, { id: 'accounts', key: 'hub.accounts' }, { id: 'directory', key: 'hub.directory' }, { id: 'branding', key: 'hub.branding' }, { id: 'client', key: 'hub.client' },
  { id: 'warpgate', key: 'hub.warpgate' }, { id: 'mcp', key: 'hub.mcp' },
  { id: 'notices', key: 'hub.notices' }, { id: 'pair', key: 'hub.pair' }, { id: 'support', key: 'hub.support' },
  { id: 'updates', key: 'hub.updates' }, { id: 'install', key: 'hub.install' }, { id: 'time', key: 'hub.time' },
];

// one list of categories on the left (Azure / Citrix settings style) instead of a row of tabs
const GROUPS: { label: { ko: string; en: string }; ids: string[] }[] = [
  { label: { ko: '플랫폼', en: 'Platform' }, ids: ['general', 'features', 'install', 'time', 'updates', 'pair', 'support'] },
  { label: { ko: '계정 · 로그인', en: 'Accounts and sign-in' }, ids: ['accounts', 'directory'] },
  { label: { ko: '화면 · 접속', en: 'Look and access' }, ids: ['branding', 'notices', 'client', 'warpgate'] },
  { label: { ko: '연동', en: 'Integrations' }, ids: ['mcp'] },
];

export function SettingsHub({ tab }: { tab?: string }) {
  const { t, pick } = useI18n();
  const { on } = useFeatures();
  const tabs = TABS.filter((x) => x.id !== 'pair' || on('ha'));
  const current = tabs.find((x) => x.id === tab)?.id;
  if (tab && !current) return <Navigate to="/admin/settings/platform" replace />;
  const id = current ?? 'general';
  const link = (x: { id: string; key: MessageKey }) => (
    <NavLink key={x.id} to={x.id === 'general' ? '/admin/settings/platform' : `/admin/settings/platform/${x.id}`} end
      className={({ isActive }) => (isActive || (x.id === 'general' && !tab) ? 'on' : '')}>
      {t(x.key)}
    </NavLink>
  );
  return (
    <div className="hub">
      <nav className="hub-nav" aria-label={t('hub.tabs')}>
        {GROUPS.map((g) => {
          const list = tabs.filter((x) => g.ids.includes(x.id));
          return list.length ? (
            <div key={g.label.en} className="hub-group">
              <div className="hub-group-label">{pick(g.label)}</div>
              {list.map(link)}
            </div>
          ) : null;
        })}
        {tabs.filter((x) => !GROUPS.some((g) => g.ids.includes(x.id))).map(link)}
      </nav>
      <div className="hub-body">
      {id === 'general' && <SettingsPage />}
      {id === 'features' && <FeaturesPage />}
      {id === 'accounts' && <AccountSettingsPage />}
      {id === 'directory' && <DirectoryPage />}
      {id === 'branding' && <BrandingPage />}
      {id === 'client' && <ClientSettingsPage />}
      {id === 'warpgate' && <WarpgatePage />}
      {id === 'mcp' && <McpPage />}
      {id === 'notices' && <NoticesPage />}
      {id === 'pair' && <ServerPairPage />}
      {id === 'support' && <SupportPage />}
      {id === 'updates' && <UpdatesPage />}
      {id === 'install' && <InstallInfoPage />}
      {id === 'time' && <NtpPage />}
      </div>
    </div>
  );
}
