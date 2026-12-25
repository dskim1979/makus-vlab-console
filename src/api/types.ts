// Shapes the console uses. Auth comes from the engine core (/api/auth/*);
// everything else from the vLAB module (/api/vlab/*), see docs/vlab-design.md 3-1, 8-3.

export type User = {
  username: string;
  role: string; // 'admin' | 'user' | 'viewer' | custom
  display_name?: string;
  email?: string;
  auth_source?: string; // 'local' | 'ldap' | 'oidc' | 'entra'
  tenant_id?: string;
  permissions?: string[];
  language?: string;
};

export type AuthStatus =
  | { authenticated: true; user: User }
  | {
      authenticated: false;
      initialized?: boolean;
      ldap_enabled?: boolean;
      oidc_enabled?: boolean;
      oidc_button_text?: string;
    };

export type LoginResult =
  | { kind: 'ok'; user: User; mustChange?: boolean }   // requires_password_change: a new password before going on
  | { kind: 'second_factor'; methods: string[] }
  | { kind: 'error'; reason: 'invalid' | 'locked' | 'network' | 'other'; message?: string };

export type DesktopState = 'ready' | 'in_use' | 'stopped' | 'provisioning' | 'error' | 'missing';

export type Desktop = {
  id: string;
  name: string;
  pool: string;
  state: DesktopState;
  os?: string;
  spec?: { cpu?: number; memory_gb?: number; gpu?: string };
  protocols: string[];
  resources?: { kind: 'card' | 'usb'; name: string }[];
  pool_type?: string;
  last_connected?: string | null;
  gpu?: { mode: 'passthrough' | 'vgpu'; label: string };
  policy?: { clipboard: Clipboard; allow_power: boolean; start_on_connect: boolean; web_ide?: ('jupyter' | 'vscode')[]; screen_thumbnail?: boolean;
    desktop_files?: 'off' | 'up' | 'down' | 'both' };
  // 공유 저장소: the user's folders on the pool's NAS, and how the last check went
  storage?: StoragePaths & { ok: boolean | null; code: string; warnings: string[] };
  // 작업 중 표시, 미뤄진 정리, 카드 사용률 (pegaprox/api/vlab_work.py)
  work?: DesktopWork;
  // 로그인됨: who is signed in right now (guest agent); null/absent when it cannot be told
  signed_in?: { user: string; domain?: string | null; login_time?: number | null }[] | null;
};

// --- shared storage (공유 저장소, makus-vlab pegaprox/vlab/nas.py) ----------------------
export type FolderKey = 'home' | 'project' | 'scratch';
export type StorageFolder = { linux: string; windows: string | null; nas: string; folder: string; quota_gb: number; retention_days?: number };
export type StoragePaths = { kind: 'nfs' | 'smb'; folders: Partial<Record<FolderKey, StorageFolder>>; data_on_nas_only: boolean };
export type StorageResult = {
  ok: boolean | null; code: string; detail: string; path: string; os: string; at: string; changed: boolean;
  warnings: string[]; usage: Partial<Record<FolderKey, number>>; paths?: StoragePaths;
};

export type Branding = {
  enabled: boolean; appName: string; browserTitle: string; logoUrl: string; loginLogoUrl: string; faviconUrl: string;
  primaryColor: string; footerText: string; loginTagline: string; docsUrl: string; supportUrl: string; feedbackUrl?: string; hideVersion: boolean;
};
export type BrandingSlot = 'logo' | 'loginLogo' | 'favicon';

// --- backup (운영 > 백업) ---------------------------------------------------------
export type BackupStorage = { storage: string; type: string; pbs: boolean; shared: boolean; status: string; used: number; total: number };
export type BackupJob = { id: string; schedule?: string; storage?: string; vmid?: string; enabled?: number | boolean; mode?: string;
  comment?: string; 'prune-backups'?: string | Record<string, number | string>; 'next-run'?: number; vlab_pool_id: string | null; vlab_pool: string | null };
export type VmBackup = { volid: string; ctime?: number; size?: number; notes?: string; storage?: string; format?: string; protected?: number | boolean;
  other_vm?: boolean };   // of an earlier VM that had the same VMID: not restorable here
export type PbsServer = { id: string; name: string; host: string; port?: number; enabled?: boolean; connected?: boolean };

export type Clipboard = 'both' | 'to_desktop' | 'from_desktop' | 'off';

export type Lease = {
  id: string;
  kind: 'card' | 'fpga' | 'gpu' | 'usb' | 'desktop';
  name: string;
  ends_at?: string;
  desktop?: string | null;
  use?: AccelUse | null;
  reclaim?: ReclaimInfo | null;
};

// --- admin (/api/vlab/admin/*) ---------------------------------------------------

export type PoolType = 'dedicated' | 'reset' | 'shared' | 'classroom' | 'buildfarm';
// pools whose desktops pass from user to user: the card's screen picture is off unless the pool turns it on
export const SHARED_SCREEN_TYPES: PoolType[] = ['reset', 'shared', 'classroom', 'buildfarm'];

// LABs: rooms of terminals and the weekly schedules of their pools (/api/vlab/admin/labs ...)
export type LabSlot = { schedule_id: string; pool_id: string; title: string; start: string; end: string; preparing?: boolean };
export type Lab = { id: string; name: string; location: string; description: string; seats: number; tenant_id: string;
  created_at: string; terminals: number; pending: number; schedules: number; current: LabSlot | null; next: LabSlot | null };
export type LabInput = { name: string; location?: string; description?: string; seats?: number };
export type Terminal = { id: string; lab_id: string | null; name: string; mac: string; ip: string; state: 'pending' | 'approved' | 'rejected';
  registered_by: string; last_seen: string | null; created_at: string; has_key?: boolean; enrollment?: TerminalEnrollment | null };
// a terminal that came in through the MOAVI Desk Agent with an enrolment code (src/api/enroll.ts): how its kiosk key
// goes out (state), whether the agent is online, and what its heartbeats said
export type AgentInfo = { hostname?: string; mac?: string; macs?: string; ip?: string; os?: string; client_version?: string;
  agent_version?: string; user_logged_in?: boolean };
export type TerminalEnrollment = { state: 'waiting' | 'delivered' | 'manual' | 'expired' | 'rejected'; code_id: string; code: string;
  code_kind?: 'admin' | 'user' | ''; requested_by?: string; created_at: string; last_poll_at: string | null; last_heartbeat_at?: string | null;
  delivered_at: string | null; online?: boolean; heartbeat_seconds?: number; info?: AgentInfo;
  recent?: { at: string; ip: string; user: boolean }[] };
export type LabAfter = 'reset' | 'off' | 'none';
// GET /api/vlab/kiosk (terminal key): the room and what runs now and next
// a booking of the room (LAB > 예약) shows in place of the class: reservation_id is set then
export type KioskSlot = Omit<LabSlot, 'schedule_id'> & { schedule_id?: string; pool: string | null;
  reservation_id?: string; kind?: 'lab' | 'seats' | 'desktops'; requester?: string; quantity?: number };
export type KioskInfo = { terminal: { id: string; name: string }; lab: { id: string; name: string; location: string };
  current: KioskSlot | null; next: KioskSlot | null; now: string };
export type LabSchedule = { id: string; lab_id: string; pool_id: string; title: string; weekdays: number[]; start_time: string;
  end_time: string; prepare_min: number; after: LabAfter; enabled: boolean; last_prepared: string; last_finished: string;
  lab: string | null; pool: string | null; pool_type: PoolType | null };
export type LabScheduleInput = { lab_id: string; pool_id: string; title?: string; weekdays: number[]; start_time: string;
  end_time: string; prepare_min: number; after: LabAfter; enabled?: boolean };
export type LabRun = { phase: 'prepare' | 'finish'; done: { id: string; name: string }[];
  skipped: { id: string; name: string; reason: string }[]; failed: { id: string; name: string; error: string }[] };


export type Pool = {
  id: string;
  name: string;
  type: PoolType;
  cluster_id: string;
  tenant_id: string;
  description: string;
  enabled: boolean;
  created_at: string;
  created_by: string;
  desktops: number;
  assigned: number;
  settings?: { gpu?: GpuPolicy; protocols?: string[]; templates?: number[]; policy?: PoolPolicy;
    shared?: { max_sessions?: number } };
};

// PUT /api/vlab/admin/pools/<id>: what the pool form changes (the cluster and the type stay)
export type PoolUpdate = {
  name?: string; description?: string; enabled?: boolean;
  settings?: { max_sessions?: number };
};

// --- pool policy (데스크톱 풀 > 풀 > 정책) ------------------------------------------
export type UsbMode = 'deny' | 'allow';
export const USB_CLASSES = ['storage', 'printer', 'smartcard', 'camera', 'audio', 'imaging', 'serial', 'wireless'] as const;
export type UsbClass = typeof USB_CLASSES[number];
export type UsbDevice = { name: string; vid: string; pid: string };
export type PoolPolicy = {
  protocols: ('vnc' | 'spice' | 'rdp')[]; spice_fullscreen: boolean;
  clipboard: Clipboard;
  usb_redirect: boolean; usb_autoshare: boolean;
  // USB 정책: deny = all but the checked kinds and devices, allow = only those (pegaprox/vlab/policy.py)
  usb_mode?: UsbMode; usb_classes?: UsbClass[]; usb_devices?: UsbDevice[];
  // RDP / browser RDP: the user's own PC drives and printers in the desktop
  client_drives: boolean; client_printers: boolean;
  // the .rdp's way: 'record' = 보안 게이트웨이 (recorded, no devices), 'devices' = its device route (rdpgw)
  rdp_route?: 'record' | 'devices';
  // 장치 연결 허용 대상: these users / departments / groups connect over the devices route anyway; nothing
  // on the user's side says so (pegaprox/vlab/policy.py)
  device_route_for?: { subject_type: 'user' | 'department' | 'group'; subject_id: string; include_children: boolean }[];
  // Windows desktops: RDP on, H.264/AVC 444 and UDP set up at the first RDP connect
  rdp_tune: boolean;
  start_on_connect: boolean; idle_shutdown_min: number; reset_on_logout: boolean;
  allow_power: boolean; max_session_hours: number;
  // a working desktop (busy GPU / CPU, a build job, the user's "작업 중") is not shut down or reset; the step waits
  defer_when_busy: boolean; busy_gpu_pct: number; busy_cpu_pct: number; defer_max_hours: number;
  web_ide: ('jupyter' | 'vscode')[]; web_ide_idle_min: number;   // 웹 IDE (research.ts)
  // SSH: 포털 브라우저 터미널(Guacamole), 연구자 자기 도구(Warpgate), 둘의 파일 전송(SFTP) 정책
  browser_ssh?: boolean; researcher_ssh?: boolean; ssh_files?: 'off' | 'down' | 'up' | 'both';
  // the portal card's screen picture (absent from engines before it: counts as on)
  screen_thumbnail?: boolean;
  // new, cloned and reset desktops join the bundled directory by themselves; null = on while it is in use
  auto_domain_join?: boolean | null;
  // 데스크톱 자동 로그인: the Windows desktops sign the portal user in over RDP, no second password;
  // the engine installs the module on them by itself (absent from older engines: off)
  desktop_sso?: boolean;
  // 포털 '파일': 내 데스크톱 MOAVI 폴더로 올리기·받기 (게스트 에이전트)
  desktop_files?: 'off' | 'up' | 'down' | 'both'; desktop_files_max_mb?: number; desktop_files_day_mb?: number;
  // 네트워크 격리: inbound only through the MOAVI gateway, in the Proxmox firewall (netiso.ts)
  net_isolation?: boolean; net_peers?: boolean; net_allow_in?: NetRule[];
  net_egress?: 'any' | 'list'; net_allow_out?: NetRule[];
  net_segment?: string;   // 네트워크 분리: a segment id (src/api/netseg.ts), '' = the VM's own bridge
  net_segment_from?: string;                        // the bridge whose NIC moves ('' = the first NIC)
  net_segment_move?: 'off' | 'idle' | 'window';     // running desktops: when next off / restart idle ones / idle ones in the window
  net_segment_window?: string;                      // 'HH:MM-HH:MM'
};
// pool: another pool's desktops instead of an address (cidr then ''); action 'drop' = 차단 (before the accepts)
export type NetRule = { cidr: string; proto: 'any' | 'tcp' | 'udp' | 'icmp'; port: string; note: string; pool?: string; action?: 'accept' | 'drop' };
export type PoolPolicyAnswer = { policy: PoolPolicy; defaults: PoolPolicy; reset_allowed: boolean };

// --- accelerators (가속 자원, docs/vlab-design.md 10-0) ---------------------------
export type GpuPolicy = { mode: 'none' | 'passthrough' | 'vgpu'; mapping?: string; mdev_type?: string; label?: string; x_vga?: boolean; mig?: boolean };
export type AccelUser = { vmid: number; name: string; node: string; status: string; slot: string; mdev: string | null;
  desktop_id: string | null; pool: string | null };
export type AccelKind = 'gpu' | 'fpga' | 'npu';
export type AccelDevice = { node: string; pciid: string; kind: AccelKind; vendor: string; vendor_id: string; device_id: string;
  model: string; subsystem: string; iommu_group: number | null; vgpu_capable: boolean; virtual_function?: boolean; used_by: AccelUser[]; mappings: string[] };
export type PciMapping = { id: string; description: string; mdev: boolean; devices: { node: string; path: string; id: string }[];
  used_by: AccelUser[]; pools: string[] };
export type AccelInventory = { devices: AccelDevice[]; mappings: PciMapping[]; mappings_readable: boolean; unreadable_nodes: string[];
  summary: { gpus: number; fpgas: number; npus?: number; vgpu_capable: number; in_use: number } };
export type VgpuProfile = { type: string; name: string; description: string; available: number; framebuffer_mb: number | null;
  max_instance: number | null; heads: number | null; max_resolution: string; mig_slices?: number | null };
export type AdminLease = {
  id: string; resource_type: 'fpga' | 'gpu' | 'npu' | 'card' | 'usb'; resource_id: string; resource_name: string; username: string;
  cluster_id: string; vmid: number; starts_at: string; ends_at: string | null; returned_at: string | null;
  state: 'active' | 'returned'; desktop_id: string | null; desktop: string | null; vm_running: boolean;
  use?: AccelUse | null; reclaim?: ReclaimInfo | null;
};
export type GpuApplyResult = { applied: string[]; failed: { id: string; name: string; error: string }[]; needs_restart: string[] };

export type AdminDesktop = Desktop & {
  vmid: number;
  has_base?: boolean;
  node: string;
  assigned_user: string | null;
  cluster_id?: string;
  pool_id?: string;
  usage?: { cpu_percent: number; cpus: number; mem: number; maxmem: number; uptime: number };
};

export type Cluster = { id: string; name: string; connected: boolean; host?: string; connection_error?: string | null; pools?: number };

export type NewCluster = { name: string; host: string; user: string; pass: string; ssl_verification: boolean };

export type Guest = {
  vmid: number;
  name: string;
  node: string;
  type: 'qemu' | 'lxc';
  status: string;
  desktop_id: string | null;
  pool_id: string | null;
};

export type AssignableUser = {
  username: string; display_name: string; role: string; auth_source: string;
  email?: string; enabled?: boolean; tenant_id?: string; desktops?: number; last_connected?: string | null;
};

export type UserAccess = {
  user: { username: string; display_name: string; role: string; auth_source: string; enabled: boolean; tenant_id: string; portal: boolean };
  desktops: { id: string; name: string; pool: string; pool_id: string; vmid: number; cluster_id: string }[];
  vm_acl: { cluster_id: string; vmid: number; desktop: string | null; source: 'vlab' | 'direct'; permissions: string[]; inherit_role: boolean }[];
  vm_acl_unavailable: boolean;
  sessions: SessionRow[];
};

// --- connecting (/api/vlab/desktops/<id>/connect) ----------------------------------

export type ConnectInfo = (
  | { type: 'vnc'; ws_path: string; password: string; session_id: string; clipboard?: Clipboard }
  | { type: 'spice'; vv: string; filename: string; session_id: string }
  | { type: 'rdp'; rdp: string; filename: string; session_id: string; via?: 'warpgate' | 'rdpgw'; cert_url?: string }
) & { storage?: StorageResult };
export type ConnectProtocol = 'vnc' | 'spice' | 'rdp';

export type PowerAction = 'start' | 'shutdown' | 'reboot' | 'stop';

// GET /api/vlab/client/config: the Windows client to offer (set under the engine's client settings)
export type ClientConfig = { latest_version: string; min_version: string; download_url: string; protocol: string; support_url: string };

export type SessionRow = {
  id: string;
  username: string;
  desktop_id: string | null;
  desktop: string;
  vmid: number | null;
  pool_id: string | null;
  pool: string;
  protocol: string;
  client_ip: string;
  started_at: string;
  ended_at: string | null;
  result: string;
};

// POST /api/vlab/admin/sessions/<id>/end: record_only when the engine does not carry the
// connection (SPICE, RDP, browser RDP) - the viewer stays open on the user's side
export type EndedSession = { id: string; username: string; protocol: string; hung_up: number; record_only: boolean };

// notices (플랫폼 설정 > 공지): the engine's broadcast banners with a start and an audience
export type NoticeSeverity = 'info' | 'warning' | 'critical';
export type Notice = {
  id: string; text: string; severity: NoticeSeverity; audience: 'all' | 'admins' | 'other';
  starts_at: string | null; expires_at: string | null; rev: number; state: 'scheduled' | 'running' | 'ended';
  created_at: string | null; created_by: string | null; updated_at: string | null; updated_by: string | null;
};
export type NoticeInput = { text: string; severity: NoticeSeverity; audience: 'all' | 'admins'; starts_at: string | null; expires_at: string | null };
// GET /api/vlab/banners: what the signed-in user sees now
export type ActiveNotice = { id: string; text: string; severity: NoticeSeverity; rev: number; expires_at: string | null };

export type Template = {
  vmid: number; name: string; node: string; type: 'qemu' | 'lxc'; spec: { cpu?: number; memory_gb?: number; disk_gb?: number };
  // with ?details=1 only
  disks?: { key: string; storage: string; volume: string; plugin: string }[] | null;
  linked_clone?: boolean | null;
  pools?: number;
  ostype?: string;   // with ?details=1 (engine claude/vm-table)
};

export type CloneResult = {
  created: { id: string; vmid: number; name: string }[];
  failed: { vmid: number; name: string; error: string } | null;
};

export type PoolResetResult = {
  reset: { id: string; name: string }[];
  skipped: { id: string; name: string; reason: 'no_base' | 'in_use' }[];
  failed: { id: string; name: string; error: string }[];
};

export type Directory = {
  ldap_enabled: boolean; ldap_server: string; ldap_port: number; ldap_use_ssl: boolean; ldap_use_starttls: boolean;
  ldap_verify_tls: boolean; ldap_bind_dn: string; ldap_bind_password: string; ldap_base_dn: string;
  ldap_user_filter: string; ldap_username_attribute: string; ldap_email_attribute: string;
  ldap_display_name_attribute: string; ldap_group_base_dn: string; ldap_group_filter: string;
  ldap_default_role: string; ldap_auto_create_users: boolean;
  ldap_group_mappings: { group_dn: string; role: string }[];
};

export type DirectoryTest = {
  steps?: { step: string; status: string; detail?: string }[];
  user?: Record<string, unknown>;
  error?: string;
};

export type Summary = {
  clusters: { total: number; connected: number };
  pools: { total: number; by_type: Partial<Record<PoolType, number>> };
  desktops: { total: number; assigned: number; in_session: number; by_state: Partial<Record<DesktopState, number>> };
  users: { total: number; enabled: number };
  sessions_today: number;
  versions: { engine: string; vlab_api: number; build: string };
};

export type AuditEntry = {
  id: number; timestamp: string; user: string; action: string; details: string | null;
  ip_address: string | null; cluster: string | null; severity?: string | null;
};
export type AuditPage = { entries: AuditEntry[]; total: number; offset: number; limit: number; has_more: boolean };
export type AuditQuery = { q?: string; user?: string; date_from?: string; date_to?: string; vlab_only?: boolean; offset?: number; limit?: number };

export type UsageDay = { date: string; sessions: number; users: number; hours: number; peak: number };
export type UsagePool = { id: string; name: string; type: PoolType; desktops: number; sessions: number; users: number;
  hours: number; utilization: number };
export type UsageUser = { username: string; sessions: number; hours: number; last: string };
export type UsageReport = {
  days: number; from: string; to: string;
  totals: { sessions: number; users: number; hours: number; avg_minutes: number; peak: number; open: number };
  by_day: UsageDay[]; by_pool: UsagePool[]; top_users: UsageUser[]; by_protocol: Record<string, number>;
  open_session_cap_hours: number;
};

export type PlatformSettings = {
  session_timeout: number; strict_session_ip: boolean;
  login_max_attempts: number; login_lockout_time: number; login_attempt_window: number;
  force_2fa: boolean; force_2fa_exclude_admins: boolean;
  password_min_length: number; password_require_uppercase: boolean; password_require_lowercase: boolean;
  password_require_numbers: boolean; password_require_special: boolean;
  password_expiry_enabled: boolean; password_expiry_days: number; password_expiry_warning_days: number;
  audit_retention_days: number; air_gap_mode: boolean;
  smtp_enabled: boolean; smtp_host: string; smtp_port: number; smtp_user: string; smtp_password: string;
  smtp_from_email: string; smtp_from_name: string; smtp_tls: boolean; smtp_ssl: boolean;
  alert_email_recipients: string[];
};

export type ClusterNode = {
  node: string; status: string; online: boolean; cpu_percent: number; cpus: number; cpu_model: string;
  mem_used: number; mem_total: number; mem_percent: number; disk_used: number; disk_total: number;
  uptime: number; loadavg: string[]; version: string; maintenance: boolean;
  guests: number; running: number; desktops: number;
  ip?: string; vcpus_given?: number; mem_given?: number;   // engine claude/vm-table
  vcpus_running?: number; mem_running?: number; cores?: number;   // engine claude/capacity-check (running guests, physical cores)
};
export type ClusterRrd = { timeframe: string; points: { t: number; cpu: number; mem: number }[]; nodes_missing: string[] };
export type ClusterStorage = {
  storage: string; type: string; shared: boolean; content: string[]; status: string;
  used: number; total: number; nodes: string[];
};

// GET /api/vlab/admin/clusters/<id>/infra - the dashboard's monitoring panels
export type InfraRange = '24h' | '7d' | '30d';
export interface InfraNode {
  name: string; status: string; cpu_pct: number; mem_pct: number; mem_used: number; mem_total: number;
  disk_pct: number; uptime: number; netin: number; netout: number;
}
export interface Infra {
  cluster_id: string; range: InfraRange; step: number; connected: boolean;
  health: { score: number | null; band: string | null; issues: string[] };
  nodes: InfraNode[];
  history: { ts: number; cpu_pct: number; mem_pct: number; vms_running: number }[];
  node_history: Record<string, { ts: number; cpu: number; mem: number }[]>;
  sessions: { ts: number; sessions: number }[];
  storages: { storage: string; node: string | null; type: string; used: number; total: number }[];
  alerts: { id: number | string; severity: string; message: string; target_type: string; target_name: string;
    metric: string; triggered_at: string; acked_at: string | null }[];
}

// 운영 > 경보: the engine's alert rules, firing incidents, mutes and notification channels
// (core routes reached through /api/vlab/admin/clusters/<id>/alerts and /alert-channels)
export type AlertSeverity = 'auto' | 'critical' | 'warning' | 'info';
export type AlertTargetType = 'cluster' | 'node' | 'vm';
export interface AlertRule {
  id: string; name: string; cluster_id?: string; metric: string; operator: string; threshold: number;
  target_type: AlertTargetType; target_id: string | number | null; channels: string[];
  severity: AlertSeverity; enabled: boolean; notify_resolved?: boolean; created_at?: string;
}
export type AlertRuleInput = Pick<AlertRule, 'name' | 'metric' | 'operator' | 'threshold' | 'target_type' | 'target_id' |
  'channels' | 'severity' | 'enabled'> & { notify_resolved?: boolean };
export interface ActiveAlert {
  id: number | string; alert_id: string; severity: string; message: string; target_type: string; target_name: string;
  metric: string; current_value: number | null; threshold: number | null; operator: string | null;
  triggered_at: string; last_fired_at: string | null; acked_at: string | null; acked_by: string | null;
  escalation_step: number | null; object_key: string | null; muted_until: string | null;
}
export interface AlertMute {
  id: string; cluster_id: string; rule_id: string; object_key: string; object_label: string | null;
  until: string; reason: string | null; created_by: string; created_at: string;
}
export interface ClusterAlerts { rules: AlertRule[]; active: ActiveAlert[]; mutes: AlertMute[] }
export type MuteInput = { minutes: number; reason?: string } & (
  { rule_id: string } | { active_alert_id: string | number; whole_object?: boolean });
export type ChannelType = 'slack' | 'discord' | 'teams' | 'ntfy' | 'generic';
export interface AlertChannel {
  id: string; name: string; type: ChannelType; url: string; token?: string; topic?: string; enabled: boolean;
}
export type AlertChannelInput = Partial<Omit<AlertChannel, 'id'>>;

// GET /api/vlab/admin/clusters/<id>/rightsizing - which VMs need more / can give back
export interface RightSizingFlag {
  kind: string; severity: string; detail: string; rationale: string;
  current?: number; recommended?: number; current_gb?: number; recommended_gb?: number;
}
export interface RightSizingRow {
  vmid: string; type: string; name: string; node: string; cpu_avg: number; cpu_p95: number; mem_avg: number; mem_max: number;
  maxcpu: number; maxmem_gb: number; samples: number; flags: RightSizingFlag[]; actions: string[];
  desktop_id: string | null; desktop: string | null; pool_id: string | null; pool: string | null; assigned_to: string | null;
}
export interface RightSizing {
  cluster_id: string; days: number; snapshots: number; min_samples: number; total_vms: number;
  counts: { grow: number; reclaim: number; idle: number; ok: number; no_data: number };
  recommendations: RightSizingRow[];
}

// --- 장시간 작업 보호 · GPU/NPU 사용률 · 유휴 카드 회수 (makus-vlab pegaprox/api/vlab_work.py) -------------
// what the guest agent read from nvidia-smi / rocm-smi / furiosa-smi / rbln-stat; 'unavailable' = no tool or
// nothing readable, 'no_agent' = the guest agent did not answer, 'off' = a card on a stopped desktop
export type AccelCard = { vendor: string; idx: number; name: string; util: number | null; mem_used_mb: number | null;
  mem_total_mb: number | null; status: 'ok' | 'unavailable' | 'no_agent' | 'off' };
export type AccelUse = { util: number | null; mem_used_mb: number | null; mem_total_mb: number | null;
  status: AccelCard['status']; at: string; vendor: string; cards: AccelCard[] };
export type WorkHold = { id: string; desktop_id: string; desktop?: string; username: string; note: string; until: string; created_at: string };
export type BusyReason = { kind: 'hold' | 'job' | 'gpu' | 'cpu'; value?: number; threshold?: number; until?: string; by?: string; note?: string; job?: string };
export type DeferAction = 'shutdown' | 'stop' | 'reboot' | 'reset' | 'expire';
export type DeferSource = 'idle' | 'session_limit' | 'lab' | 'booking' | 'schedule';
export type Deferral = { id: string; desktop_id: string; desktop?: string | null; pool_id?: string | null; action: DeferAction; source: DeferSource;
  source_id: string; username: string; reason: BusyReason; first_at: string; checked_at: string; deadline: string;
  state: 'waiting' | 'done' | 'forced' | 'dropped' | 'cancelled' | 'failed'; ended_at: string | null; result: string };
export type DesktopWork = { hold: WorkHold | null; deferrals: Deferral[]; use: AccelUse | null };
export type ReclaimInfo = { state: 'suggested' | 'dismissed' | 'returned'; suggested_at: string; avg_util: number | null };
export type WorkSettings = { sample_minutes: number; retention_days: number; hold_max_hours: number;
  reclaim: { enabled: boolean; idle_hours: number; threshold_pct: number; auto_return: boolean; auto_return_hours: number } };
export type UseSummary = { measured_hours: number; idle_hours: number; off_hours: number; unmeasured_hours: number;
  util_avg: number | null; util_max: number | null };

// 운영 > 플랫폼 설정 > 설치 정보 (GET /api/vlab/admin/install): set at install, shown only.
export type InstallInfo = {
  hostname: string; url: string; crl_url: string;
  ports: { https: number; http: number };
  warpgate: { on: boolean; http: number; rdp: number; ssh: number; vnc: number };
  directory: { on: boolean; realm: string; domain: string; fqdn: string; ip: string };
  ntp_servers?: string[];   // 플랫폼 설정 > 시간 동기화 (install.sh's VLAB_NTP_SERVERS until it is saved there)
};
