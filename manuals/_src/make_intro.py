# -*- coding: utf-8 -*-
"""MOAVI Desk 제품 소개 (dark deck)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pptx.enum.shapes import MSO_SHAPE
from kit import Deck, DARK, F_BOLD, F_SEMI, F_REG, IMG
from diagrams import architecture
from pptx.util import Inches

D = Deck(DARK, 'MOAVI Desk 제품 소개 · (주)매커스시스템즈')
T = DARK


def head(s, kicker, title, sub=None):
    D.text(s, 0.55, 0.42, 10, 0.3, kicker, 13, font=F_SEMI, color=T['accent'])
    D.text(s, 0.55, 0.72, 12.2, 0.6, title, 30, font=F_BOLD)
    if sub:
        D.text(s, 0.55, 1.42, 12.2, 0.4, sub, 16, color=T['sub'])


def points(s, items, x=0.55, y=2.1, w=4.5):
    for h, b in items:
        D.rect(s, x, y + 0.06, 0.08, 0.62, fill=T['accent'])
        D.text(s, x + 0.25, y, w - 0.25, 0.35, h, 17, font=F_SEMI)
        D.text(s, x + 0.25, y + 0.38, w - 0.25, 0.7, b, 13, color=T['sub'])
        y += 1.22
    return y


def feature(kicker, title, sub, items, img, crop=None, caption=None, diff=None):
    s = D.new()
    head(s, kicker, title, sub)
    points(s, items)
    px, py, pw, ph = D.image(s, img, 5.35, 2.0, 7.45, 4.65, crop=crop)
    if caption:
        D.text(s, 5.35, py + ph + 0.08, 7.45, 0.3, caption, 11, color=T['sub'], align='c')
    if diff:
        D.rect(s, 0.55, 6.15, 4.5, 0.62, fill='#113B3A', line=T['accent'])
        D.text(s, 0.75, 6.2, 4.2, 0.52, [[('기존 VDI와 다른 점  ', F_SEMI, T['accent']), (diff, F_REG, '#FFFFFF')]], 12, anchor='m')
    return s


# 1 cover
s = D.new(footer=False)
s.shapes.add_picture(os.path.join(IMG, 'client-moavi.png'), Inches(0.6), Inches(0.6), Inches(0.75), Inches(0.75))
D.text(s, 1.5, 0.72, 5, 0.5, [[('MOAVI ', F_BOLD, '#FFFFFF'), ('Desk', F_BOLD, T['accent'])]], 26)
D.rect(s, 0.6, 2.05, 0.9, 0.07, fill=T['accent'])
D.text(s, 0.6, 2.3, 6.2, 1.8, [[('라이선스 비용 없는', F_BOLD, '#FFFFFF')], [('가상 데스크톱', F_BOLD, T['accent'])]], 40, spacing=1.05)
D.text(s, 0.6, 4.05, 6.0, 0.4, 'Proxmox VE 기반 VDI · 가상 실습실', 18, font=F_SEMI, color='#FFFFFF')
D.text(s, 0.6, 4.55, 5.9, 1.0, '데스크톱은 데이터센터에 두고, 사용자는 브라우저나\n전용 앱(Windows · macOS · Android)으로 어디서나 접속합니다.', 14, color=T['sub'])
D.image(s, 'portal.png', 6.9, 1.25, 5.9, 4.6)
cards = [('100% 오픈소스', '사용자 · 접속 수 과금 없음'), ('보안 게이트웨이 내장', '세션 녹화 · 직접 접속 차단'),
         ('논리적 망분리', 'VLAN · 풀 방화벽 · 구성도'), ('실습실 · GPU · FPGA', '예약 · 키오스크 · 카드 대여')]
for i, (a, b) in enumerate(cards):
    x = 0.6 + i * 3.08
    D.rect(s, x, 6.05, 2.9, 0.95, fill=T['card'], line=T['line'])
    D.text(s, x + 0.2, 6.15, 2.6, 0.35, a, 15, font=F_SEMI)
    D.text(s, x + 0.2, 6.52, 2.6, 0.35, b, 12, color=T['sub'])

# 2 why different
s = D.new()
head(s, 'WHY MOAVI DESK', '기존 VDI와 무엇이 다른가', 'Citrix · Horizon · AVD가 별도 제품과 구독으로 채우는 부분을 기본으로 넣었습니다.')
diffs = [('01', '비용 구조', 'VDI 소프트웨어도, 하이퍼바이저(Proxmox VE)도 무료입니다. 사용자 수 · 동시 접속 수로 과금하지 않습니다.'),
         ('02', 'AD 내장', 'Samba AD 도메인 컨트롤러가 설치 묶음에 있습니다. Windows Server를 따로 세우지 않아도 도메인 조인 · 자동 로그인이 됩니다.'),
         ('03', '논리적 망분리', '데스크톱은 VLAN · VXLAN 분리 망에, 사용자 PC는 게이트웨이로 화면만 받습니다. 풀 방화벽 · 복사 방향 · 장치 통제까지 기본.'),
         ('04', '실습실 · 연구', 'LAB 예약 · 키오스크, GPU · NPU · FPGA 카드 대여, GPU 작업 큐, 빌드 팜을 한 콘솔에서 운영합니다.'),
         ('05', '소스 공개', '엔진 · 콘솔 AGPL-3.0, 클라이언트 MIT. 보안 감사와 현장 맞춤 수정이 가능합니다.'),
         ('06', '한국어 · 국산 지원', '화면 · 문서가 한국어이고, 국산 NPU(FuriosaAI · Rebellions · DEEPX)를 다룹니다.')]
for i, (n, h, b) in enumerate(diffs):
    c, r = i % 3, i // 3
    x, y = 0.55 + c * 4.13, 2.05 + r * 2.45
    D.rect(s, x, y, 3.95, 2.25, fill=T['card'], line=T['line'])
    D.text(s, x + 0.25, y + 0.2, 1, 0.4, n, 20, font=F_BOLD, color=T['accent'])
    D.text(s, x + 0.25, y + 0.62, 3.5, 0.4, h, 18, font=F_SEMI)
    D.text(s, x + 0.25, y + 1.08, 3.5, 1.1, b, 12.5, color=T['sub'])

# 3 comparison table
s = D.new()
head(s, 'COMPARISON', '한눈에 비교', None)
rows = [['', 'MOAVI Desk', 'Citrix DaaS / CVAD', 'Omnissa Horizon\n(옛 VMware Horizon)', 'Azure Virtual Desktop'],
        ['라이선스', '무료 오픈소스\n(구축 대행만 유상)', '사용자 · 동시 접속 구독', '사용자 · 동시 접속 구독', 'Azure 사용량 +\nWindows 사용 권한'],
        ['하이퍼바이저 · 위치', 'Proxmox VE\n(온프레미스)', 'vSphere · Hyper-V 등\n온프레미스 · 클라우드', 'vSphere 중심\n온프레미스 · 클라우드', 'Azure 클라우드\n(Azure Local 선택)'],
        ['화면 프로토콜', 'RDP(H.264 · UDP)\nSPICE · VNC · 브라우저', 'HDX', 'Blast · PCoIP', 'RDP (Shortpath)'],
        ['게이트웨이 · 세션 녹화', '설치 묶음에 포함\n(Warpgate · rdpgw)', 'NetScaler Gateway 별도\n녹화는 상위 에디션', 'UAG 별도\n녹화는 별도 구성', '관리형 게이트웨이\n녹화는 서드파티'],
        ['디렉터리 (AD)', 'Samba AD 내장\n(기관 AD · LDAP도 연결)', 'AD 별도 구축', 'AD 별도 구축', 'AD DS · Entra ID\n별도 구성'],
        ['망분리 · 세그먼테이션', 'SDN 분리 망 · 풀 방화벽 ·\n풀 간 규칙 · 구성도 포함', '네트워크 장비 · 별도 제품', 'NSX 등 별도 라이선스', 'Azure NSG 직접 구성'],
        ['실습실 · GPU · FPGA', '예약 · 키오스크 ·\n카드 대여 · 작업 큐 포함', '별도 구성', '별도 구성', '별도 구성'],
        ['소스 공개', '공개 (AGPL · MIT)', '비공개', '비공개', '비공개']]
D.table(s, 0.55, 1.45, 12.25, rows, col_w=[1.6, 2.4, 2.2, 2.2, 2.2], size=11, row_h=0.57, hl_col=1)
D.text(s, 0.55, 6.72, 12.2, 0.3, '2026년 11월 공개 자료 기준. 상용 제품의 기능 · 가격은 에디션과 계약에 따라 다릅니다.', 11, color=T['sub'])

# 4 architecture
s = D.new()
head(s, 'ARCHITECTURE', '서버 한 대와 Proxmox 클러스터', '사용자 PC가 닿는 곳은 MOAVI Desk 서버(443) 하나입니다. 데스크톱 IP는 사용자에게 보이지 않습니다.')
architecture(D, s, y0=2.15, dark=True)

# 5 portal
feature('USER WORKSPACE', '로그인하면 내 데스크톱이 바로', '배정된 데스크톱을 카드로 보여 주고, 버튼 하나로 접속합니다.',
        [('실제 화면 미리 보기', '켜진 데스크톱의 화면, 사용 중인 사람, 남은 작업을 카드에서 봅니다.'),
         ('필요한 정보만', '카드 · GPU · 내 폴더(NAS) · 작업 보호 상태를 한 줄씩 보여 줍니다.'),
         ('관리자 공지', '점검 · 배포 안내가 화면 위에 뜹니다.')],
        'portal.png', diff='설치 없이 브라우저로 시작')

# 6 connect choices
feature('ACCESS', '접속 방식을 고르면 그게 기본', '풀 정책이 허용한 방식 중에서 사용자가 고릅니다.',
        [('RDP (원격 데스크톱)', 'Windows는 첫 접속 때 H.264/AVC 444 · UDP를 엔진이 맞춥니다.'),
         ('브라우저 콘솔', '프로그램 없이 Chrome · Edge에서 엽니다.'),
         ('SPICE 파일', 'Linux 데스크톱 · USB 리디렉션에 씁니다.')],
        'portal-rdp.png', crop=(420, 40, 1300, 540), diff='프로토콜 하나에 묶이지 않음')

# 7 clients
s = D.new()
head(s, 'CLIENTS', '전용 클라이언트 — Windows · macOS · Android', '한 릴리스(1.1.5)로 세 OS를 냅니다. RDP를 앱 창 안에 띄우고, 장치를 체크박스로 고릅니다.')
D.image(s, 'client-main.png', 0.55, 2.0, 6.3, 3.45)
D.text(s, 0.55, 5.52, 6.3, 0.3, 'Windows — 데스크톱 목록 · 화면 미리 보기 · 장치 체크박스', 12, color=T['sub'], align='c')
D.image(s, 'client-mac-window.png', 7.05, 2.0, 3.9, 2.45)
D.text(s, 7.05, 4.5, 3.9, 0.3, 'macOS — 앱 창 안의 원격 화면', 12, color=T['sub'], align='c')
D.image(s, 'client-android-phone.png', 11.15, 2.0, 1.65, 3.3)
D.text(s, 10.95, 5.35, 2.05, 0.3, 'Android', 12, color=T['sub'], align='c')
for i, (a, b) in enumerate([('빠른 접속', '데스크톱을 고르는 순간 로그인을 준비'), ('자체 전체 화면', '위쪽 막대: 장치 · 한/영 · Ctrl+Alt+Del'),
                            ('세 OS 같은 화면', 'MSI · DMG(arm64 · x64) · APK')]):
    x = 0.55 + i * 4.13
    D.rect(s, x, 5.95, 3.95, 0.85, fill=T['card'], line=T['line'])
    D.text(s, x + 0.2, 6.02, 3.6, 0.3, a, 14, font=F_SEMI, color=T['accent'])
    D.text(s, x + 0.2, 6.38, 3.6, 0.35, b, 12, color=T['sub'])
D.text(s, 7.05, 4.85, 3.9, 0.6, 'macOS · Android 화면은 자동 시험(CI)에서 영어 설정으로 캡처했습니다.', 10, color=T['foot'], align='c')

# 8 devices
feature('DEVICES', 'USB · 드라이브 · 프린터는 풀 정책대로', '관리자가 허용한 장치만 넘어가고, 데스크톱도 같은 값을 스스로 지킵니다.',
        [('장치 종류별 허용 · 차단', '저장 장치 · 스마트카드 · 카메라 · 오디오 등, 특정 VID · PID만 허용도 가능.'),
         ('녹화냐 장치냐', '녹화 방식은 장치를 막고, 장치 연결 방식은 내 PC 드라이브 · 프린터 · USB를 씁니다.'),
         ('사용자는 체크박스로', '허용된 것 중 이번에 넘길 장치를 고릅니다.')],
        'device-route-policy.png', crop=(353, 480, 1073, 800), diff='.rdp 파일을 고쳐도 켜지지 않음')

# 9 gateway
s = D.new()
head(s, 'SECURITY GATEWAY', '모든 접속은 보안 게이트웨이를 거칩니다', '풀마다 두 경로 중 하나를 고릅니다. 비밀번호는 저장 · 전달하지 않고, 1회용 티켓만 씁니다.')
D.image(s, 'gateway-routes.png', 0.55, 1.95, 8.2, 4.62, border=False)
y = 2.05
for h, b in [('① 녹화 방식 (Warpgate)', '브라우저 RDP · SSH, RDP 파일. 세션 녹화, 클립보드 · 파일 통제.'),
             ('② 장치 연결 방식 (rdpgw)', '암호화된 RDP를 그대로 전달. 드라이브 · 프린터 · USB 사용, 접속은 감사 로그.'),
             ('직접 접속 차단', 'Proxmox 방화벽이 MOAVI 서버에서 온 RDP · SSH · VNC만 받습니다.')]:
    D.rect(s, 9.0, y, 3.8, 1.38, fill=T['card'], line=T['line'])
    D.text(s, 9.2, y + 0.14, 3.45, 0.35, h, 14, font=F_SEMI, color=T['accent'])
    D.text(s, 9.2, y + 0.52, 3.45, 0.8, b, 12, color=T['sub'])
    y += 1.55

# 9b logical network separation
s = D.new()
head(s, 'LOGICAL NETWORK SEPARATION', '논리적 망분리 — 장비 추가 없이', '업무 PC와 데스크톱을 다른 망에 두고, 둘 사이에는 화면만 오갑니다.')
flow = [('사용자 PC', '업무망 · 집 · 외부', '데스크톱 IP를\n알 수도, 닿을 수도 없음'),
        ('MOAVI 게이트웨이', '443 하나만 열림', '화면 · 입력만 전달\n세션 녹화 · 감사 로그'),
        ('분리 망 데스크톱', 'VLAN · VXLAN (Proxmox SDN)', '풀마다 방화벽\nVM 안에서 끌 수 없음'),
        ('인터넷 · 연구망', '풀 정책의 나감 규칙', '허용한 주소 · 포트만')]
for i, (a, b, c) in enumerate(flow):
    x = 0.55 + i * 3.13
    D.rect(s, x, 2.05, 2.75, 2.2, fill=T['card'], line=T['accent'] if i in (1, 2) else T['line'], lw=1.5)
    D.text(s, x + 0.2, 2.2, 2.4, 0.4, a, 17, font=F_SEMI, color=T['accent'] if i in (1, 2) else '#FFFFFF')
    D.text(s, x + 0.2, 2.65, 2.4, 0.35, b, 12, color=T['sub'])
    D.text(s, x + 0.2, 3.2, 2.4, 0.9, c, 13, color='#FFFFFF')
    if i < 3:
        D.text(s, x + 2.75, 2.85, 0.38, 0.5, '→', 22, font=F_BOLD, color=T['accent'], align='c')
D.text(s, 0.55, 4.55, 12, 0.35, '풀 정책으로 정하는 반출 · 반입 통제', 16, font=F_SEMI)
ctl = [('복사 · 붙여넣기', '양방향 · PC→데스크톱만 ·\n데스크톱→PC만 · 사용 안 함'),
       ('드라이브 · USB · 프린터', '장치 종류 · VID/PID별 허용,\n녹화 방식은 장치 차단'),
       ('파일 주고받기', '포털 파일 전송,\n모두 기록'),
       ('직접 접속 차단', 'MOAVI 서버에서 온\nRDP · SSH · VNC만 받음')]
for i, (a, b) in enumerate(ctl):
    x = 0.55 + i * 3.13
    D.rect(s, x, 5.0, 2.85, 1.35, fill='#113B3A', line=T['accent'])
    D.text(s, x + 0.2, 5.1, 2.6, 0.35, a, 14, font=F_SEMI, color=T['accent'])
    D.text(s, x + 0.2, 5.48, 2.6, 0.8, b, 12, color='#FFFFFF')
D.text(s, 0.55, 6.5, 12.2, 0.3, '물리 망분리(PC 두 대) 대신 서버 · 스위치는 그대로 두고 VLAN · VXLAN으로 나눕니다. 인증 · 규정 적합성은 기관 기준에 맞춰 따로 확인하세요.', 11, color=T['sub'])

# 10 isolation
feature('NETWORK ISOLATION', '풀마다 격리 — 게이트웨이만 들어옵니다', '풀 정책에서 켜면 Proxmox 방화벽이 그 풀의 데스크톱에 바로 걸립니다.',
        [('들어오는 통신', 'MOAVI 게이트웨이만. 같은 풀끼리 통신은 선택.'),
         ('추가로 열 포트', '필요한 포트 · 주소만 엽니다(예: 연구망 SSH).'),
         ('나가는 통신', '모두 허용 또는 목록만. VM 안의 관리자도 끌 수 없습니다.')],
        'pool-net-iso.png', diff='NSX 같은 별도 제품 없이')

# 11 micro-segmentation map
s = D.new()
head(s, 'NETWORK MAP', '네트워크 구성도 — 물리에서 VM까지 선으로', 'Proxmox 실제 상태를 읽어 들어오는 길 → 노드 브리지 → 분리 망 → 풀 → VM을 잇습니다.')
px, py, pw, ph = D.image(s, 'net-map-flow.png', 0.55, 1.95, 8.55, 4.75, crop=(0, 0, 1595, 720))
y = 2.0
for h, b in [('물리 · 논리 함께', '노드 브리지(vmbr)와 VLAN · 분리 망을 나란히. 관리망에 붙은 데스크톱도 보입니다.'),
             ('풀 · VM까지', '풀마다 열린 포트, VM마다 NIC · IP · 노드 · 방화벽 상태.'),
             ('선으로 읽는 문제', '파란 점선 = 풀 간 허용 포트, 빨간 점선 = 문제 · 차단. 심각한 것부터 목록으로.')]:
    D.rect(s, 9.35, y + 0.06, 0.08, 0.62, fill=T['accent'])
    D.text(s, 9.6, y, 3.25, 0.35, h, 15, font=F_SEMI)
    D.text(s, 9.6, y + 0.36, 3.25, 1.0, b, 12, color=T['sub'])
    y += 1.5

# 12 pool-to-pool
s = D.new()
head(s, 'MICRO-SEGMENTATION', '풀 사이 통신을 표로 정하고 바로 적용', '칸을 누르면 그 풀의 규칙 창이 열립니다. 저장하면 Proxmox 방화벽에 바로 반영됩니다.')
px, py, pw, ph = D.image(s, 'net-matrix.png', 0.55, 2.0, 7.3, 4.3, crop=(243, 500, 1400, 850))
D.text(s, 0.55, py + ph + 0.1, 7.3, 0.3, '풀 간 통신 — 보내는 풀 × 받는 풀, 허용 · 차단 · 열림', 12, color=T['sub'], align='c')
px, py, pw, ph = D.image(s, 'net-rules.png', 8.1, 2.0, 4.7, 4.3)
D.text(s, 8.1, py + ph + 0.1, 4.7, 0.3, '풀 규칙 — 다른 풀에서 허용, 주소 차단', 12, color=T['sub'], align='c')

# 12b built-in AD
s = D.new()
head(s, 'BUILT-IN DIRECTORY', 'AD 서버를 따로 세우지 않아도 됩니다', '설치 묶음의 Samba AD DC를 켜면 포털 계정이 곧 도메인 계정입니다.')
points(s, [('Windows Server 없이 도메인', 'DC를 위한 Windows Server · 별도 VM이 필요 없습니다. 도메인 조인 · 그룹 · OU를 콘솔에서 관리합니다.'),
           ('계정 하나로 끝', '포털에서 가입 · 비밀번호 변경하면 DC에 바로 반영되고, 데스크톱 자동 로그인으로 이어집니다.'),
           ('기관 AD가 있으면 그대로', '기존 AD · LDAP에 연결해 계정과 그룹 → 역할을 가져옵니다.')])
px, py, pw, ph = D.image(s, 'settings-directory.png', 5.35, 2.0, 7.45, 2.0, crop=(475, 178, 1580, 400))
D.text(s, 5.35, py + ph + 0.06, 7.45, 0.3, '설정 › 도메인 — 내장 디렉터리 상태 · 동기화', 11, color=T['sub'], align='c')
px, py2, pw, ph = D.image(s, 'users-ad.png', 5.35, py + ph + 0.5, 7.45, 6.6 - (py + ph + 0.5), crop=(245, 225, 1580, 670))
D.text(s, 5.35, py2 + ph + 0.06, 7.45, 0.3, '사용자 › AD 디렉터리 — OU · 그룹 · 사용자 · 컴퓨터', 11, color=T['sub'], align='c')
D.rect(s, 0.55, 6.15, 4.5, 0.62, fill='#113B3A', line=T['accent'])
D.text(s, 0.75, 6.2, 4.2, 0.52, [[('기존 VDI와 다른 점  ', F_SEMI, T['accent']), ('AD가 없는 곳도 바로 시작', F_REG, '#FFFFFF')]], 12, anchor='m')

# 13 auto sign-in
feature('WINDOWS AUTO SIGN-IN', '포털 로그인 한 번이면 바탕 화면까지', 'Moavi Logon — 비밀번호를 두 번 넣지 않습니다.',
        [('자동 도메인 조인', '새로 만들거나 초기화된 데스크톱이 스스로 도메인에 들어갑니다.'),
         ('스스로 설치', '모듈이 데스크톱에 자동 설치되고, 조인할 때 LSA 보호를 끄고 한 번 재시작합니다.'),
         ('내장 AD', '기관 AD가 없으면 설치 묶음의 Samba AD를 켭니다. 포털 계정 = 데스크톱 계정.')],
        'pool-auto-signin.png', crop=(353, 92, 1073, 808), diff='별도 SSO 제품 없이')

# 14 deploy
feature('PROVISIONING', '다섯 단계로 데스크톱 배포', '풀 → 이미지 → VM → 사용자 · 부서 → 검토 후 배포.',
        [('풀 종류 다섯 가지', '전용 · 초기화 · 공유 · 일정형(수업) · 빌드 팜.'),
         ('템플릿까지 콘솔에서', 'ISO 업로드 → VM 만들기 → 무인 설치 템플릿(일반 업무 · GPU · FPGA 등).'),
         ('새 버전 일괄 교체', '골든 이미지 새 버전으로 데스크톱을 한꺼번에 바꿉니다(접속 중은 건너뜀).')],
        'pools-deploy.png', crop=(228, 88, 1600, 740))

# 15 dashboard
feature('OPERATIONS', '운영 대시보드와 증설 예측', '상태 점수 · 추이 · 경보와 함께, 언제 자원이 모자랄지 미리 계산합니다.',
        [('대시보드', 'CPU · 메모리 · VM · 접속 추이, 노드별 부하, 활성 경보.'),
         ('증설 예측', '추세선으로 기준에 닿는 날을 30 · 90 · 180일 단위로.'),
         ('200대 규모', '데스크톱 200대 규모에 맞춰 목록 · 구성도를 다듬었습니다.')],
        'admin-dashboard.png')

# 16 lab
s = D.new()
head(s, 'UNIVERSITY LAB', '대학 실습실 — 시간표 · 예약 · 키오스크', '수업 시간에 맞춰 데스크톱을 미리 켜고, 끝나면 초기화합니다.')
for i, (im, cap) in enumerate([('reservations.png', 'LAB 예약 — 달력 · 승인 · 충돌 표시 · 반복'), ('kiosk.png', 'LAB 키오스크 — 로그인하면 수업 데스크톱으로 바로')]):
    x = 0.55 + i * 6.2
    px, py, pw, ph = D.image(s, im, x, 2.0, 6.0, 4.3)
    D.text(s, x, py + ph + 0.1, 6.0, 0.3, cap, 12, color=T['sub'], align='c')

# 17 research
s = D.new()
head(s, 'GPU · FPGA RESEARCH', 'GPU · NPU · FPGA 카드를 나눠 쓰기', '카드 재고 · 대여 · 예약, GPU 작업 큐와 할당량, FPGA 보드(JTAG) · 빌드 팜까지.')
for i, (im, cap) in enumerate([('accel-inventory.png', '카드 재고 — GPU · vGPU · MIG · FPGA · 국산 NPU'), ('gpu-queue.png', 'GPU 작업 큐 — 공정 분배 · 할당량 · GPU-시간')]):
    x = 0.55 + i * 6.2
    px, py, pw, ph = D.image(s, im, x, 2.0, 6.0, 4.3)
    D.text(s, x, py + ph + 0.1, 6.0, 0.3, cap, 12, color=T['sub'], align='c')

# 18 availability
s = D.new()
head(s, 'AVAILABILITY', '멈추지 않게 — HA · 서버 이중화 · 백업', 'Proxmox HA, MOAVI Desk 활성 · 대기 서버, Proxmox Backup Server를 콘솔에서 다룹니다.')
for i, (im, cap) in enumerate([('cluster-ha.png', 'Proxmox HA — 리소스 등록 · 그룹 · 상태'), ('server-pair.png', 'MOAVI Desk 서버 이중화 — 활성 · 대기 · 승격')]):
    x = 0.55 + i * 6.2
    px, py, pw, ph = D.image(s, im, x, 2.0, 6.0, 4.1)
    D.text(s, x, py + ph + 0.1, 6.0, 0.3, cap, 12, color=T['sub'], align='c')
D.text(s, 0.55, 6.5, 12.25, 0.3, '데스크톱은 풀 단위로 Proxmox Backup Server에 예약 백업하고, 서버 설정은 vlab-config 볼륨 하나를 백업합니다.', 13, color=T['text'], align='c')

# 18b sizing
s = D.new()
head(s, 'SIZING', '동시 접속이 몰려도 버티는 규모', '노드 한 대가 빠져도(N+1) 모든 데스크톱이 켜지게 잡고, 운영 중에는 증설 시점을 미리 알려 줍니다.')
D.table(s, 0.55, 1.95, 7.2, [['규모', '노드', '노드 사양', 'MOAVI 서버'],
    ['소규모 ~50대', '3대', '24~32코어 · 256~384 GB', '4 vCPU · 8 GB'],
    ['중규모 ~200대', '4대', '64코어 · 1 TB', '8 vCPU · 16 GB'],
    ['대규모 ~500대', '6대 이상', '96코어 · 1.5 TB', '16 vCPU · 32 GB × 2']],
    col_w=[1.7, 1.1, 2.4, 2.0], size=12, row_h=0.62, hl_col=None)
D.text(s, 0.55, 4.6, 7.2, 0.3, '지식 업무 4 vCPU · 8 GB 기준. 스토리지 NVMe(Ceph), 노드 10 GbE + 스토리지 25 GbE.', 11, color=T['sub'])
for j, (h, b) in enumerate([('계산 방법까지 제공', '작업 유형별 사양 · 과할당 · IOPS · 대역폭과 선정 예를 구축 매뉴얼에 담았습니다.'),
                            ('폭주를 막는 장치', '수업 전 미리 켜기, 유휴 종료, 공유 풀 상한, 무거운 풀 노드 분리.')]):
    yy = 5.05 + j * 0.85
    D.rect(s, 0.55, yy + 0.05, 0.08, 0.6, fill=T['accent'])
    D.text(s, 0.8, yy, 7.0, 0.3, h, 14, font=F_SEMI)
    D.text(s, 0.8, yy + 0.33, 7.0, 0.4, b, 12, color=T['sub'])
px, py, pw, ph = D.image(s, 'forecast.png', 8.0, 1.95, 4.8, 4.3, crop=(242, 50, 1400, 605))
D.text(s, 8.0, py + ph + 0.08, 4.8, 0.3, '증설 예측 — 추세로 기준에 닿는 날', 11, color=T['sub'], align='c')

# 19 profiles
feature('SITE PROFILES', '필요한 메뉴만 보이게', '처음 설치할 때 쓰는 곳을 고르면 그 메뉴만 켜집니다. 나중에 언제든 바꿉니다.',
        [('일반 업무 VDI', '사무실 · 지점 · 원격 근무.'),
         ('대학교 실습실 · 연구소', 'LAB · 가입 · 대량 계정, 연구 데이터 반출 통제.'),
         ('+ FPGA · GPU·AI', '어느 프로필에나 연구 기능을 더합니다.')],
        'setup-profile.png')

# 20 adoption
s = D.new()
head(s, 'ADOPTION', '도입 방법', '직접 설치하면 비용이 들지 않습니다. 필요하면 (주)매커스시스템즈가 구축을 대행합니다.')
steps = [('1', '파일럿', '서버 1대 · 노드 1~3대\n데스크톱 10~30대로 시작'), ('2', '확대', '풀 · 정책 · 도메인 조인\n네트워크 격리 적용'),
         ('3', '운영', 'HA · 서버 이중화 · 백업\n증설 예측으로 계획')]
for i, (n, h, b) in enumerate(steps):
    x = 0.55 + i * 4.13
    D.rect(s, x, 2.2, 3.95, 2.6, fill=T['card'], line=T['line'])
    D.text(s, x + 0.3, 2.4, 1, 0.6, n, 34, font=F_BOLD, color=T['accent'])
    D.text(s, x + 0.3, 3.15, 3.4, 0.4, h, 20, font=F_SEMI)
    D.text(s, x + 0.3, 3.65, 3.4, 1.0, b, 14, color=T['sub'])
D.rect(s, 0.55, 5.2, 12.25, 1.2, fill='#113B3A', line=T['accent'])
D.text(s, 0.85, 5.35, 11.7, 0.95, [[('소스 · 설치 문서  ', F_SEMI, T['accent']), ('github.com/dskim1979/makus-vlab (엔진) · makus-vlab-console (콘솔) · moavi-desk (클라이언트)', F_REG, '#FFFFFF')],
                                    [('구축 · 기술 지원  ', F_SEMI, T['accent']), ('(주)매커스시스템즈 · support.makussystems.co.kr', F_REG, '#FFFFFF')]], 14, spacing=1.5)

# 21 closing
s = D.new(footer=False)
s.shapes.add_picture(os.path.join(IMG, 'client-moavi.png'), Inches(6.17), Inches(2.0), Inches(1.0), Inches(1.0))
D.text(s, 0.5, 3.25, 12.33, 0.7, [[('MOAVI ', F_BOLD, '#FFFFFF'), ('Desk', F_BOLD, T['accent'])]], 36, align='c')
D.text(s, 0.5, 4.15, 12.33, 0.5, '데스크톱은 데이터센터에, 사용자는 어디서나.', 18, color=T['sub'], align='c')
D.text(s, 0.5, 5.2, 12.33, 0.4, '(주)매커스시스템즈 · support.makussystems.co.kr', 14, font=F_SEMI, align='c')

out = sys.argv[1]
D.save(out)
print('slides', D.n, out)
