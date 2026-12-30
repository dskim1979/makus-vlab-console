// Admin console menu: modules (home tiles) and their pages (left menu). Related screens are
// tabs of one page; a page or tab tagged with feature groups shows only when the site uses one
// of them (플랫폼 설정 > 기능, src/features.tsx). Each tab names the screen it shows by its old
// "module/page" key (`render`); an old address redirects to its tab (AdminModule.tsx).
import type { FeatureGroup } from '../api/features';
import type { IconName } from '../components/Icon';
import type { Localized } from '../i18n';

export type { IconName };

export type AdminTab = { id: string; label: Localized; render: string; feature?: FeatureGroup[] };

export type AdminPage = {
  id: string;
  label: Localized;
  phase: number; // implementation phase, docs/vlab-design.md 12
  feature?: FeatureGroup[];
  tabs?: AdminTab[];
  render?: string;  // a page without tabs: the screen it shows (default: module/page)
  hidden?: boolean; // reachable by address (a drill-down), not in the menu
};

export type Tone = 'blue' | 'violet' | 'teal' | 'orange' | 'green' | 'navy' | 'slate' | 'pink';

export type NavGroup = 'monitor' | 'inventory' | 'research' | 'config';

/** Sidebar headings, as Horizon has them: watch (모니터), what is managed (인벤토리), research
 *  resources (only when one of their features is on), and set-up (구성). 대시보드 opens 모니터. */
export const NAV_GROUPS: { id: NavGroup; label: Localized }[] = [
  { id: 'monitor', label: { ko: '모니터', en: 'Monitor' } },
  { id: 'inventory', label: { ko: '인벤토리', en: 'Inventory' } },
  { id: 'research', label: { ko: '연구 자원', en: 'Research' } },
  { id: 'config', label: { ko: '구성', en: 'Configuration' } },
];

/** Where 플랫폼 설정 lives (its sections are /<tab> under it). */
export const SETTINGS_PATH = '/admin/settings/platform';

export type AdminModule = {
  id: string;
  group: NavGroup;
  icon: IconName;
  tone: Tone; // the module's colour: home tile, sidebar icon, page header
  label: Localized;
  summary: Localized;
  pages: AdminPage[];
  vlabOnly?: boolean;
};

const T = (id: string, ko: string, en: string, render: string, feature?: FeatureGroup[]): AdminTab => ({ id, label: { ko, en }, render, feature });

export const MODULES: AdminModule[] = [
  // ---- 모니터 (대시보드 is /admin, drawn by the sidebar above these) ----
  {
    id: 'sessions', group: 'monitor', icon: 'link', tone: 'slate',
    label: { ko: '세션', en: 'Sessions' },
    summary: { ko: '접속 기록', en: 'Session log' },
    pages: [
      { id: 'list', label: { ko: '세션', en: 'Sessions' }, phase: 1, render: 'ops/sessions' },
    ],
  },
  {
    id: 'events', group: 'monitor', icon: 'list', tone: 'slate',
    label: { ko: '이벤트', en: 'Events' },
    summary: { ko: '경보, 작업 진행, 감사 기록', en: 'Alerts, tasks, audit log' },
    pages: [
      { id: 'list', label: { ko: '이벤트', en: 'Events' }, phase: 1, tabs: [
        T('alerts', '경보', 'Alerts', 'ops/alerts'), T('tasks', '작업 진행', 'Tasks', 'ops/tasks'),
        T('audit', '감사 기록', 'Audit log', 'ops/audit')] },
    ],
  },
  {
    id: 'reports', group: 'monitor', icon: 'ops', tone: 'slate',
    label: { ko: '보고서', en: 'Reports' },
    summary: { ko: '시스템 요약, 사용률, 운영 보고서(PDF)', en: 'System summary, usage, operations report (PDF)' },
    pages: [
      { id: 'list', label: { ko: '보고서', en: 'Reports' }, phase: 1, tabs: [
        T('summary', '시스템 요약', 'System summary', 'ops/summary'), T('usage', '사용률', 'Usage', 'ops/reports'),
        T('pdf', '운영 보고서 (PDF)', 'Operations report (PDF)', 'ops/report')] },
    ],
  },
  // ---- 인벤토리 ----
  {
    id: 'pools', group: 'inventory', icon: 'pool', tone: 'violet',
    label: { ko: '데스크톱 풀', en: 'Desktop pools' },
    summary: { ko: '풀(배포 · 정책 · 권한)', en: 'Pools (deploy, policy, access)' },
    pages: [
      { id: 'list', label: { ko: '데스크톱 풀', en: 'Desktop pools' }, phase: 1, render: 'pools/list' },
      { id: 'deploy', label: { ko: '데스크톱 배포', en: 'Deploy desktops' }, phase: 1, hidden: true, render: 'pools/deploy' },
    ],
  },
  {
    id: 'machines', group: 'inventory', icon: 'vm', tone: 'violet',
    label: { ko: '가상머신', en: 'Machines' },
    summary: { ko: '모든 VM, 풀별 상태, 유지 관리 작업(업데이트 · 검사)', en: 'All VMs, state by pool, maintenance (updates, scans)' },
    pages: [
      { id: 'list', label: { ko: '가상머신', en: 'Machines' }, phase: 1, tabs: [
        T('list', '목록', 'List', 'vms/desktops'), T('status', '풀별 상태', 'By pool', 'pools/status'),
        T('maintenance', '유지 관리', 'Maintenance', 'pools/maintenance')] },
    ],
  },
  {
    id: 'images', group: 'inventory', icon: 'box', tone: 'blue',
    label: { ko: '이미지', en: 'Images' },
    summary: { ko: '템플릿 · 기본 제공 · 환경 카탈로그, ISO로 VM 만들기 · ISO 라이브러리', en: 'Templates, starters, environments, VM from ISO, ISO library' },
    pages: [
      { id: 'templates', label: { ko: '이미지', en: 'Images' }, phase: 1, tabs: [
        T('templates', '템플릿', 'Templates', 'vms/templates'),
        T('desktpl', '기본 제공', 'Starters', 'vms/desktpl'),
        T('environments', '환경 카탈로그', 'Environments', 'vms/environments', ['gpuai', 'fpga']),
        T('create', 'ISO로 VM 만들기', 'VM from an ISO', 'vms/create'), T('isos', 'ISO 라이브러리', 'ISO library', 'vms/isos')] },
    ],
  },
  {
    id: 'users', group: 'inventory', icon: 'users', tone: 'teal',
    label: { ko: '사용자 · 그룹', en: 'Users and groups' },
    summary: { ko: '사용자, 가입 심사, 부서, AD, 역할, 유효 권한', en: 'Users, sign-up review, departments, AD, roles, effective access' },
    pages: [
      { id: 'list', label: { ko: '사용자 · 그룹', en: 'Users and groups' }, phase: 1, tabs: [
        T('list', '사용자', 'Users', 'users/list'), T('signups', '가입 심사', 'Sign-up review', 'users/signups', ['signup']),
        T('departments', '부서', 'Departments', 'users/departments', ['org', 'signup']),
        T('ad', 'AD 디렉터리', 'AD directory', 'users/ad'),
        T('roles', '역할', 'Roles', 'users/roles', ['org']), T('access', '유효 권한 조회', 'Effective access', 'users/access', ['org'])] },
      { id: 'access', label: { ko: '유효 권한 조회', en: 'Effective access' }, phase: 1, hidden: true, render: 'users/access' },
    ],
  },
  {
    id: 'labs', group: 'inventory', icon: 'lab', tone: 'orange',
    label: { ko: '실습실', en: 'Labs' },
    summary: { ko: 'LAB, 단말, 예약, 사용 일정, 일정형 풀', en: 'Labs, terminals, bookings, schedules, scheduled pools' },
    pages: [
      { id: 'list', label: { ko: '실습실', en: 'Labs' }, phase: 1, feature: ['lab'], tabs: [
        T('list', 'LAB', 'Labs', 'labs/list'), T('terminals', '단말', 'Terminals', 'labs/terminals'),
        T('reservations', '예약', 'Bookings', 'labs/reservations'), T('schedules', '사용 일정', 'Schedules', 'labs/schedules'),
        T('pools', '일정형 풀', 'Scheduled pools', 'labs/pools')] },
    ],
  },
  // ---- 연구 자원 (feature groups) ----
  {
    id: 'accel', group: 'research', icon: 'gpu', tone: 'green', vlabOnly: true,
    label: { ko: '가속기', en: 'Accelerators' },
    summary: { ko: '카드(재고 · vGPU · MIG · 매핑 · 점검), 대여, GPU 작업(큐 · 할당량 · 웹 IDE), 보드 LAB · 빌드 팜 · 라이선스', en: 'Cards (inventory, vGPU, MIG, mappings, checks), loans, GPU jobs (queue, quotas, web IDE), board lab, build farm, licences' },
    pages: [
      { id: 'cards', label: { ko: '카드', en: 'Cards' }, phase: 1, feature: ['gpuai', 'fpga'], tabs: [
        T('inventory', '재고', 'Inventory', 'accel/inventory'), T('vgpu', 'vGPU 프로필', 'vGPU profiles', 'accel/vgpu', ['gpuai']),
        T('mappings', '리소스 매핑', 'Resource mappings', 'accel/mappings'), T('checks', '패스스루 점검', 'Passthrough checks', 'accel/checks')] },
      { id: 'loans', label: { ko: '카드 대여', en: 'Card loans' }, phase: 1, feature: ['gpuai', 'fpga'], tabs: [
        T('leases', '대여 현황', 'Loans', 'accel/leases'), T('bookings', '예약', 'Bookings', 'accel/bookings'),
        T('usage', '사용 보고서', 'Usage report', 'accel/usage')] },
      { id: 'gpujobs', label: { ko: 'GPU 작업', en: 'GPU jobs' }, phase: 1, feature: ['gpuai'], tabs: [
        T('queue', '작업 큐', 'Job queue', 'accel/gpuqueue'), T('quotas', '할당량', 'Quotas', 'accel/quotas'),
        T('usage', 'GPU-시간', 'GPU-hours', 'accel/gpuusage'), T('ide', '웹 IDE', 'Web IDE', 'accel/ide')] },
      { id: 'boards', label: { ko: '보드 LAB(JTAG)', en: 'Board lab (JTAG)' }, phase: 1, feature: ['fpga'], tabs: [
        T('boards', '보드', 'Boards', 'accel/boards'), T('gateways', 'JTAG 게이트웨이', 'JTAG gateways', 'accel/jtag-gateways')] },
      { id: 'buildfarm', label: { ko: '빌드 팜', en: 'Build farm' }, phase: 1, feature: ['fpga'], tabs: [
        T('farm', '작업 큐', 'Job queue', 'accel/buildfarm'), T('ci', 'CI 연동', 'CI', 'accel/ci'), T('results', '결과물 보관', 'Results kept', 'accel/artifacts')] },
      { id: 'licenses', label: { ko: '라이선스 서버', en: 'License servers' }, phase: 1, feature: ['fpga'], render: 'accel/licenses' },
    ],
  },
  {
    id: 'data', group: 'research', icon: 'layers', tone: 'pink',
    label: { ko: '연구 데이터', en: 'Research data' },
    summary: { ko: '데이터셋, 반출 승인 · 규칙, 용량, 반출 보고서', en: 'Datasets, export approvals and rules, capacity, export report' },
    pages: [
      { id: 'datasets', label: { ko: '연구 데이터', en: 'Research data' }, phase: 1, feature: ['data'], tabs: [
        T('datasets', '데이터셋', 'Datasets', 'data/datasets'), T('requests', '반출 승인', 'Export approvals', 'data/requests'),
        T('policies', '반출 · 업로드 규칙', 'Rules', 'data/policies'),
        T('usage', '용량', 'Capacity', 'data/usage'), T('report', '반출 보고서', 'Export report', 'data/report')] },
    ],
  },
  // ---- 구성 ----
  {
    id: 'cluster', group: 'config', icon: 'cluster', tone: 'navy',
    label: { ko: '인프라', en: 'Infrastructure' },
    summary: { ko: '클러스터(개요 · 노드 · 스토리지 · 네트워크 · 고가용성), 클러스터 연결, 백업', en: 'Cluster (overview, nodes, storage, network, HA), connections, backup' },
    pages: [
      { id: 'overview', label: { ko: '인프라', en: 'Infrastructure' }, phase: 1, tabs: [
        T('overview', '개요', 'Overview', 'cluster/overview'), T('nodes', '노드', 'Nodes', 'cluster/nodes'),
        T('storage', '스토리지', 'Storage', 'cluster/storage'), T('netmap', '네트워크 구성도', 'Network map', 'cluster/netmap'), T('network', '네트워크 분리', 'Network segments', 'cluster/network'),
        T('ha', '고가용성(HA)', 'High availability', 'cluster/ha', ['ha']),
        T('connections', '클러스터 연결', 'Connections', 'cluster/connections'), T('backup', '백업 (PBS)', 'Backup (PBS)', 'ops/backup')] },
    ],
  },
  {
    id: 'access', group: 'config', icon: 'shield', tone: 'violet',
    label: { ko: '접속 정책', en: 'Access policies' },
    summary: { ko: 'USB 장치, 외부 데스크톱', en: 'USB devices, external desktops' },
    pages: [
      { id: 'policy', label: { ko: '접속 정책', en: 'Access policies' }, phase: 1, feature: ['external'], tabs: [
        T('usb', 'USB 장치', 'USB devices', 'pools/usb'),
        T('external', '외부 데스크톱', 'External desktops', 'pools/external')] },
    ],
  },
  {
    id: 'settings', group: 'config', icon: 'gear', tone: 'slate',
    label: { ko: '설정', en: 'Settings' },
    summary: { ko: '플랫폼 설정(일반 · 기능 · 계정 · 도메인 · 화이트라벨 · 클라이언트 · 게이트웨이 · 공지 · 연동)', en: 'Platform settings (general, features, accounts, domain, look, client, gateway, notices, integrations)' },
    pages: [
      { id: 'platform', label: { ko: '설정', en: 'Settings' }, phase: 1, render: 'ops/settings' },
    ],
  },
];

export type FeatureCheck = (g?: FeatureGroup[]) => boolean;

export function visibleTabs(p: AdminPage, on: FeatureCheck): AdminTab[] {
  return (p.tabs ?? []).filter((t) => on(t.feature));
}

export function pageVisible(p: AdminPage, on: FeatureCheck): boolean {
  return !p.hidden && on(p.feature) && (!p.tabs || visibleTabs(p, on).length > 0);
}

export function visibleModules(on: FeatureCheck): (AdminModule & { visiblePages: AdminPage[] })[] {
  return MODULES.map((m) => ({ ...m, visiblePages: m.pages.filter((p) => pageVisible(p, on)) })).filter((m) => m.visiblePages.length > 0);
}

// Pages that were split up when the menu was regrouped (가상머신 -> 데스크톱 · 이미지, then the 12-30 VDI menu): old
// "module/page[/tab]" -> new address. Pages that moved whole are found by their render key below.
const LEGACY: Record<string, string> = {
  // 가상머신 -> 데스크톱 · 이미지 (11-28)
  'vms/desktops': '/admin/machines/list/list', 'vms/desktops/list': '/admin/machines/list/list', 'vms/desktops/status': '/admin/machines/list/status',
  'vms/desktops/create': '/admin/images/templates/create', 'vms/desktops/isos': '/admin/images/templates/isos',
  'vms/images': '/admin/images/templates', 'vms/images/templates': '/admin/images/templates/templates',
  'vms/images/desktpl': '/admin/images/templates/desktpl', 'vms/images/environments': '/admin/images/templates/environments',
  // 1.5.x menu -> 모니터 · 인벤토리 · 구성 (12-30)
  'pools/vms': '/admin/machines/list/list', 'pools/vms/list': '/admin/machines/list/list', 'pools/vms/status': '/admin/machines/list/status',
  'pools/maintenance': '/admin/machines/list/maintenance',
  'pools/access': '/admin/access/policy', 'pools/access/usb': '/admin/access/policy/usb', 'pools/access/external': '/admin/access/policy/external',
  'images/build': '/admin/images/templates/create', 'images/build/create': '/admin/images/templates/create', 'images/build/isos': '/admin/images/templates/isos',
  'users/perm': '/admin/users/list/roles', 'users/perm/roles': '/admin/users/list/roles', 'users/perm/access': '/admin/users/list/access',
  'labs/schedule': '/admin/labs/list/reservations', 'labs/schedule/reservations': '/admin/labs/list/reservations',
  'labs/schedule/schedules': '/admin/labs/list/schedules', 'labs/schedule/pools': '/admin/labs/list/pools',
  'data/usage': '/admin/data/datasets/usage', 'data/usage/usage': '/admin/data/datasets/usage', 'data/usage/report': '/admin/data/datasets/report',
  'ops/summary': '/admin/reports/list/summary', 'ops/summary/summary': '/admin/reports/list/summary', 'ops/summary/tasks': '/admin/events/list/tasks',
  'ops/logs': '/admin/sessions/list', 'ops/logs/sessions': '/admin/sessions/list', 'ops/logs/audit': '/admin/events/list/audit',
  'ops/alerts': '/admin/events/list/alerts',
  'ops/reports': '/admin/reports/list/usage', 'ops/reports/usage': '/admin/reports/list/usage', 'ops/reports/pdf': '/admin/reports/list/pdf',
  'cluster/connections': '/admin/cluster/overview/connections', 'cluster/backup': '/admin/cluster/overview/backup',
};

export function legacyPath(moduleId?: string, pageId?: string, subId?: string): string | null {
  if (!moduleId || !pageId) return null;
  return LEGACY[`${moduleId}/${pageId}/${subId ?? ''}`] ?? LEGACY[`${moduleId}/${pageId}`] ?? null;
}

/** Where an old "module/page" address lives now: [module, page, tab]. */
export function findRender(key: string): [string, string, string | undefined] | null {
  for (const m of MODULES) {
    for (const p of m.pages) {
      if (p.tabs) {
        const t = p.tabs.find((x) => x.render === key);
        if (t) return [m.id, p.id, t.id];
      } else if ((p.render ?? `${m.id}/${p.id}`) === key) {
        return [m.id, p.id, undefined];
      }
    }
  }
  return null;
}

export function findModule(id?: string) {
  return MODULES.find((m) => m.id === id);
}
