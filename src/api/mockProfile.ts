// Mock mode only (screenshots, demos): the sample data follows the site profile. With GPU · AI
// and FPGA off the research desktops and pools read as an office's (Vivado build VMs become
// developer desktops, the cards and vGPUs are left out), so a general-VDI demo shows no FPGA.
// The demo build (npm run build:demo) opens on the general office profile: Windows 11 office
// desktops, departments, the web portal and the client, backup and HA first. ?profile=research&
// bundles=gpuai,fpga (or 설정 > 기능) brings the research sample back.
const KEY = 'vlab.mock.features';

type MockFeatures = { profile: string | null; groups: string[]; chosen: boolean };
/** What the demo build shows before anyone picks: the general office VDI with HA. */
export const DEMO_DEFAULT: MockFeatures = { profile: 'general', groups: ['external', 'ha', 'org'], chosen: true };
export const isDemo = import.meta.env.VITE_DEMO === '1';

// the profile in effect: ?profile= on the first load, then what features.ts kept, then the demo default
function state(): MockFeatures | null {
  try {
    const q = new URLSearchParams(window.location.search);
    if (q.get('setup') === '1') return null;
    const p = q.get('profile');
    if (p) return { profile: p, groups: [...(p === 'university' ? ['lab'] : []), ...(q.get('bundles') ?? '').split(',').filter(Boolean)], chosen: true };
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as MockFeatures;
  } catch { return null; }
  return isDemo ? DEMO_DEFAULT : null;
}

function groups(): string[] | null {
  const f = state();
  return f && f.chosen && Array.isArray(f.groups) ? f.groups : null;
}

/** The general office VDI sample (the demo's default): Windows 11 office pools, departments, no lab rooms. */
export function officeDemo(): boolean {
  const f = state();
  return !!f && f.chosen && f.profile === 'general' && !f.groups.includes('gpuai') && !f.groups.includes('fpga');
}

const NAMES: [RegExp, string][] = [
  [/vivado-build-0?(\d+)/g, 'dev-ubuntu-0$1'], [/gpu-build-0?(\d+)/g, 'dev-ubuntu-1$1'], [/gpu-ws-(\w+)/g, 'office-win11-$1'],
  [/board-lab-zcu102/g, 'office-win11-12'], [/ai-ws-03/g, 'office-win11-03'],
  [/FPGA 빌드 팜/g, '개발팀'], [/A100 학습 팜/g, '개발팀 2'], [/GPU 학습 팜/g, '개발팀 2'], [/보드 LAB/g, '인사팀'], [/AI 연구실/g, '영업팀'],
  [/Rocky Linux 9/g, 'Ubuntu 22.04'], [/LLM 실습 \(A100 MIG\)/g, '디자인팀 (고사양)'], [/A100 3g\.40gb 한 조각씩/g, 'CAD · 영상 편집용 고사양 데스크톱'],
];
// without LAB the lab rooms read as shared office desktops
const LAB_NAMES: [RegExp, string][] = [[/공용 LAB A/g, '공용 데스크톱'], [/lab-win11-(\d+)/g, 'shared-win11-$1'], [/교육장 A 수업용/g, '교육용']];
// the general office sample: a company's departments, domain and file server instead of a university's
const OFFICE_NAMES: [RegExp, string][] = [
  [/lab-win11-0([1-3])/g, 'office-win11-0$1'], [/lab-win11-0([4-6])/g, 'shared-win11-0$1'],
  [/공과대학 > /g, ''], [/공과대학/g, '경영지원본부'], [/전자공학과/g, '인사팀'], [/컴퓨터공학과/g, '영업팀'],
  [/FPGA 설계 연구실/g, '재무팀'], [/연구개발본부/g, '개발팀'], [/비전 연구실/g, '마케팅팀'],
  [/데이터베이스 실습 수강생/g, '영업팀 신규 입사자'], [/FPGA 연구실 신입 연구원/g, '재무팀 인턴'],
  [/univ\.ac\.kr/g, 'corp.example'], [/lab\.example/g, 'corp.example'], [/lab\.local/g, 'corp.local'],
  [/DC=univ,DC=ac,DC=kr/g, 'DC=corp,DC=example'], [/CN=Lab-Users/g, 'CN=Office-Users'],
  [/\/export\/eda\//g, '/export/office/'], [/\/export\/board-lab\//g, '/export/office/'],
  [/LLaMA 파인튜닝 3 epoch/g, '월말 결산 엑셀 매크로 실행 중'], [/강의실 풀은 다음 수업부터/g, '공용 데스크톱은 다음 로그인부터'],
  [/교육장 A/g, '교육장'], [/신입 연구원 교육·사내 교육/g, '신입 사원 교육'], [/FPGA 설계 기초/g, '신입 사원 OA 교육'],
  [/연구원 전용 VM/g, '신규 입사자 데스크톱'], [/신규 연구원용 Windows 11/g, '신규 입사자용 Windows 11'],
  [/공용 리눅스 서버/g, '업무 앱 서버'], [/EDA 툴 · 터미널 서버/g, '그룹웨어 · ERP 원격 앱'],
  [/측정실 PC \(오실로스코프\)/g, '본사 사무실 PC'], [/계측 장비 연결 PC/g, '재택근무 때 내 자리 PC로'],
  [/CUDA 12\.4 · PyTorch · Jupyter/g, 'Adobe CC · AutoCAD · Office'], [/ubuntu-ai-pytorch/g, 'win11-design-golden'],
  [/CUDA 12\.4/g, 'Adobe CC 2026'], [/PyTorch 2\.4\.1\+cu124/g, 'AutoCAD 2026'], [/NVIDIA driver 550\.127\.05/g, 'Microsoft 365'],
  [/win11-실습-골든/g, 'win11-사무용-골든'], [/교육 · 연구 목적으로만/g, '회사 업무 목적으로만'],
  [/LAB-PVE/g, 'HQ-PVE'], [/공용 LAB A/g, 'Windows 11 사무용'], [/tpl-win11-lab/g, 'tpl-win11-office'], [/tpl-rocky9-vivado/g, 'tpl-ubuntu22-dev'],
];
// lists of cards become empty lists, a card or vGPU object goes (the screens read lists with .map)
const EMPTY = new Set(['resources', 'cards', 'leases']);
const DROP = new Set(['gpu', 'gpu_util', 'card', 'lease']);
const OFFICE_DROP = new Set([...DROP, 'use']);   // no GPU · NPU meters on office desktops

/** The sample answer as the current profile would show it. */
export function forProfile<T>(v: T): T {
  const g = groups();
  if (!g || g.includes('gpuai') || g.includes('fpga') || v === undefined || v === null) return v;
  let s: string;
  try { s = JSON.stringify(v); } catch { return v; }
  if (s === undefined) return v;
  const lab = g.includes('lab');
  const office = officeDemo();
  for (const [re, to] of [...(office ? OFFICE_NAMES : []), ...NAMES, ...(lab ? [] : LAB_NAMES)]) s = s.replace(re, to);
  const drop = office ? OFFICE_DROP : DROP;
  return JSON.parse(s, (k, val) => (EMPTY.has(k) && Array.isArray(val) ? [] : drop.has(k) && val && typeof val === 'object' && !Array.isArray(val) ? undefined : val)) as T;
}
