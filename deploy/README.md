# vLAB 설치 (docker compose)

Linux 서버 한 대에 `docker compose up` 한 번으로 설치한다. 시험용·파일럿용 기준이며, 이중화와 오프라인 설치 묶음은 다음 단계.

| 컨테이너 | 하는 일 | 원본 |
|---|---|---|
| `vlab-proxy` | 콘솔 화면, HTTPS(443), `/api` 를 엔진으로 전달 (VNC 웹소켓 포함) | 이 저장소 |
| `vlab-engine` | vLAB 엔진 (화면 없이 API 만, `WEB_UI=0`) | `makus-vlab` |
| `warpgate`, `warpgate-setup` | 접근 게이트웨이(bastion) — 데스크톱 RDP/SSH/VNC를 한 곳으로 중계, 웹 RDP/SSH·1회용 티켓·세션 녹화·비밀번호 비저장 (켜기: `VLAB_WARPGATE=1`) | 공식 이미지 |
| `vlab-directory` | **선택**(`VLAB_DIRECTORY=1`) — 내장 디렉터리(Samba AD DC). AD 가 없는 곳에서 포털 계정 = 데스크톱 계정 | 이 저장소 `deploy/directory/` (Debian 12 · Samba 4.17) |

사용자 PC 에서 열어야 하는 포트는 **443 하나**다. SPICE 를 쓰면 사용자 PC → Proxmox 노드 **3128**(spiceproxy)도 열어야 한다.
엔진 → Proxmox 는 **8006**(API).

## 준비
- Linux (Ubuntu 22.04/24.04, Debian 12 등), Docker Engine 24 이상과 compose 플러그인
- 두 저장소를 같은 폴더에 나란히 받는다

```bash
mkdir -p ~/vlab && cd ~/vlab
git clone <makus-vlab 저장소> makus-vlab
git clone <makus-vlab-console 저장소> makus-vlab-console
```

## 설치

```bash
cd ~/vlab/makus-vlab-console/deploy
./install.sh                                       # 접속 주소 · 포트 · 내장 도메인을 묻고 .env 에 저장한 뒤 시작
docker compose ps                                  # vlab-proxy·vlab-engine (+ VLAB_WARPGATE=1 이면 warpgate) running
```

`install.sh` 는 다음을 묻는다. 정한 값은 콘솔 **운영 > 플랫폼 설정 > 설치 정보** 에서 본다(화면에서는 바꾸지 않는다).
- **접속 주소**(`VLAB_HOSTNAME`), **HTTPS · HTTP 포트**: 다른 프로그램이 쓰는 포트면 다시 묻는다. 나중에 `install.sh` 를 다시 실행해 바꿀 수 있다.
- **내장 도메인**(내장 디렉터리를 쓸 때): 도메인 이름 · 짧은 이름 · 데스크톱 망 주소. **도메인은 처음 시작할 때 만들어지고 그 뒤에는 바꿀 수 없다** —
  확인할 때 도메인 이름을 한 번 더 입력해야 저장된다. 이미 만든 뒤에 다시 실행하면 묻지 않는다.
  같은 이유로 HTTP 포트도 처음에 정한다(내장 도메인의 로그인 인증서에 들어가, 바꾸면 자동 로그인이 멈출 수 있다).

`.env` 를 직접 써도 된다(`echo "VLAB_HOSTNAME=vlab.lab.example" > .env` 뒤 `docker compose up -d --build`). `install.sh` 는 묻는 값만 고치고 다른 줄은 그대로 둔다.

브라우저로 `https://vlab.lab.example` 을 연다. 처음에는 자체 서명 인증서라 경고가 나온다 → 아래 "인증서 바꾸기".

### 포트 바꾸기
기본 포트를 이미 다른 서비스가 쓰면 `install.sh` 를 다시 실행하거나 `.env` 에 바꿀 포트만 넣고 `docker compose up -d` 를 다시 한다. 접속 주소 · 게이트웨이 주소 · 인증서의 CRL 주소는 이 값을 따라간다.

| `.env` | 기본 | 쓰는 곳 |
|---|---|---|
| `VLAB_HTTPS_PORT` | 443 | 콘솔 · 포털 · 장치 연결(rdpgw). 바꾸면 `https://<주소>:<포트>` 로 연다 |
| `VLAB_HTTP_PORT` | 80 | https 로 넘기기, 데스크톱 로그인 인증서의 CRL. 데스크톱 망에서 닿아야 한다 |
| `VLAB_WARPGATE_HTTP_PORT` | 8888 | Warpgate 관리자 화면 · 브라우저 RDP/SSH |
| `VLAB_WARPGATE_RDP_PORT` · `_SSH_PORT` · `_VNC_PORT` | 3389 · 2222 · 5900 | Warpgate 로 여는 RDP · SSH · VNC |

## 첫 설정
> **첫 설정을 마칠 때까지 443 을 다른 사람에게 열지 않는다.** 관리자가 아직 없는 동안에는 먼저 접속한 사람이 관리자를 만든다.
> (방화벽으로 관리자 PC 만 허용하거나, 서버에서 `ssh -L 8443:localhost:443` 로 터널을 열어 `https://localhost:8443` 으로 설정)

1. 브라우저로 주소를 열면 **첫 설정** 화면이 나온다 → 관리자 아이디·비밀번호를 정한다 (비밀번호 규칙은 엔진의 비밀번호 정책을 따른다)
2. 자동으로 로그인되어 대시보드에 **어떤 곳에서 쓰시나요?** 가 뜬다 → 사이트 프로필(일반 업무 VDI · 소규모 연구실 · 대학교 실습실 ·
   연구소 · 기업 R&D)과 연구 분야(FPGA 개발 · GPU · AI 연구)를 고르고 **이대로 시작**. 고른 기능의 메뉴만 보이고, 나중에
   **운영 > 플랫폼 설정 > 기능** 에서 바꾸거나 묶음을 하나씩 켜고 끈다(꺼진 기능의 데이터는 지우지 않는다)
3. **클러스터 > 클러스터 연결** → Proxmox 클러스터 연결 (노드 주소, `root@pam`, 비밀번호)
4. **운영 > 플랫폼 설정 > 도메인(AD/LDAP)** — 기관의 AD 를 쓰면 설정. 사용자가 데스크톱을 쓰려면 **기본 역할을 "사용자"** 로 (조회 전용은 포털을 못 쓴다)
5. **데스크톱 풀 > 풀** — 풀 만들기 → 템플릿에서 만들기 (또는 VM 넣기) → 사용자 할당
6. 사용자는 같은 주소로 로그인해 **내 데스크톱** 에서 접속

**고급 — 무인 설치에서 프로필 미리 정하기**: `.env` 에 `VLAB_PROFILE=general|small_lab|university|research` 와
`VLAB_FEATURES=gpuai,fpga`(더할 묶음, 쉼표)를 넣으면 엔진이 처음 한 번 그 값으로 정하고 첫 설정의 프로필 화면을 건너뛴다.
이미 고른 뒤에는 `.env` 를 바꿔도 덮어쓰지 않는다(콘솔에서 바꾼다).

## 브라우저 RDP · SSH
번들 Guacamole 는 이 제거 커밋에서 걷어냈다. 브라우저 RDP·브라우저 SSH 는 Warpgate 가 맡는다(아래).
Warpgate 를 켜지 않으면 브라우저 RDP 가 없다 — 이 커밋은 Warpgate 웹 RDP 를 실클러스터에서 검증하고
`web_rdp_provider=warpgate` 로 바꾼 **뒤에만** 적용한다. 되돌리기: 이 커밋을 `git revert`.

## Warpgate 접근 게이트웨이(bastion)
모든 데스크톱 RDP/SSH/VNC 를 Warpgate(Apache-2.0) 한 곳으로 중계한다. 대상 IP 가 사용자에게 숨고,
세션이 녹화되며, 접속할 때 **사용자·데스크톱 비밀번호를 저장·전달하지 않는다**(그 사용자+그 대상에만
쓸 수 있는 1회용·단시간 티켓). 번들 Guacamole 를 걷어낸 뒤에는 브라우저 RDP/SSH 도 Warpgate 가 맡으므로 `VLAB_WARPGATE=1` 이 필요하다.

1. `.env` 에 다음을 넣고 `docker compose up -d`:
   ```
   VLAB_WARPGATE=1
   VLAB_WARPGATE_ADMIN_PASSWORD=<Warpgate 관리자 UI 로그인 비밀번호>
   # VLAB_WARPGATE_HOST=warpgate.lab.example   # 비우면 VLAB_HOSTNAME 을 쓴다
   ```
   `warpgate-setup` 가 첫 기동 때 `warpgate-data` 볼륨에 설정을 만든다(HTTP 8888, SSH 2222,
   RDP 3389, VNC 5900, 세션 녹화 켜짐; 이미 있으면 건너뜀). 열리는 포트: 8888(관리자 UI·브라우저
   RDP/SSH·관리자 API), 2222/3389/5900(native SSH/RDP/VNC).
2. **연결은 자동**: 엔진이 첫 기동 때 위 비밀번호로 Warpgate 에 로그인해 API 토큰을 만들고, 코어 DB 키로
   봉인해 저장한다(base URL `https://<VLAB_WARPGATE_HOST>:8888`, 포트는 `.env` 값).
   콘솔 > 플랫폼 설정 > **보안 게이트웨이**에서 '연결됨'만 확인한다. 이미 설정이 있으면 건드리지 않는다.
   RDP 를 3389 가 아닌 포트로 게시했다면 `VLAB_WARPGATE_RDP_PORT` 도 `.env` 에 넣는다.
3. **수동 연결(자동이 실패했을 때)**: Warpgate UI(`https://<호스트>:8888/@warpgate`)에 admin 으로 로그인 →
   Profile > API tokens 에서 토큰을 만들어 콘솔 > 플랫폼 설정 > **보안 게이트웨이**에 넣고 **연결 테스트** 후 저장.
4. **직접 접속 차단**: `proxmox-firewall/` 의 `moavi-relay` 에 Warpgate 주소를 넣어 데스크톱의
   RDP/SSH/VNC 를 Warpgate 에서만 받게 한다.
5. **Warpgate 로그인을 MOAVI Desk 로그인으로**: `.env` 에 `VLAB_WARPGATE_OIDC_SECRET=<openssl rand -hex 32 값>`.
   `warpgate-setup` 이 `warpgate.yaml` 에 `MOAVI Desk` 로그인(sso_providers `moavi-desk`)을 한 번 넣고, 엔진이
   그 로그인을 포털 세션으로 받아 준다(비밀번호 없음). 포털의 보안 게이트웨이 링크 → Warpgate 로그인 화면에서
   **MOAVI Desk** 한 번 → 데스크톱. Warpgate 세션이 남아 있는 동안은 바로 열린다. 이미 설치된 곳은
   `docker compose up -d && docker compose restart warpgate`. 다른 sso_providers 가 이미 있으면 setup 은 손대지 않으니
   엔진 `docs/warpgate-gateway.md` 4-6 의 항목을 직접 넣는다.

인증은 비밀번호를 저장하지 않는다: VNC 는 인증 없음, SSH 는 Warpgate 공개키, RDP 는 자동 로그인하지
않는 모드(`interactive_logon`; NLA 가 필요하면 콘솔의 Warpgate 설정에 **서비스 계정**만 넣는다 —
사용자 비밀번호가 아니다). 외부 OIDC/LDAP 로그인과 디렉터리 연동은 Warpgate `config.yaml` 에서 설정한다.

### 장치 연결 방식 (rdpgw) — RDP 파일에서 드라이브·프린터·USB
![보안 게이트웨이: 녹화 방식과 장치 연결 방식](../docs/images/gateway-routes.png)

Warpgate 는 녹화하려고 RDP 를 풀었다 다시 맺으며 장치 채널을 버린다. 장치가 꼭 필요한 풀만 **장치 연결 방식**으로
보낸다: 번들 rdpgw(Apache-2.0, RD Gateway)가 암호화된 RDP 를 그대로 데스크톱까지 실어 나른다. 녹화는 되지 않고
접속은 감사 로그에 남는다. 브라우저 RDP 는 그대로 Warpgate 로 녹화된다.

1. `.env` 에 넣고 `docker compose up -d`:
   ```
   VLAB_RDPGW=1
   VLAB_RDPGW_KEY=<openssl rand -hex 16 값, 정확히 32자>
   # VLAB_RDPGW_HOST=vdi.lab.example:443   # 비우면 VLAB_HOSTNAME:VLAB_HTTPS_PORT
   ```
   포트를 따로 열지 않는다. vlab-proxy(443)가 `/remoteDesktopGateway/` 만 rdpgw 로 넘긴다.
2. 풀 정책 > **USB · 장치** > RDP 파일 경로 **장치 연결**. 드라이브·프린터·USB 는 같은 화면의 스위치를 따르고,
   Windows 데스크톱은 그 값을 스스로도 지킨다(.rdp 를 고쳐도 켜지지 않는다).
3. **인증서**: Windows 원격 데스크톱은 믿지 않는 게이트웨이에 붙지 않는다. 콘솔 인증서가 자체 서명이면 사용자 PC 에서
   포털의 **게이트웨이 인증서 받기**(`/moavi-gateway.crt`)를 "신뢰할 수 있는 루트 인증 기관"에 한 번 설치한다.
   IP 로 접속하는 곳은 `VLAB_HOSTNAME` 을 그 IP 로 둔다(IP 항목이 들어간다). 자체 서명 인증서는 `VLAB_HOSTNAME` 이 바뀌거나
   끝나기 30일 전이면 vlab-proxy 가 시작할 때 새로 만든다 — 그때 PC 에 다시 설치한다. 공인 인증서를 쓰면 이 단계가 없다.
4. 토큰: 엔진이 접속마다 만든다(5분, 그 사용자·그 데스크톱·받은 PC 주소). 비밀번호는 들어 있지 않다.

### 연구자 네이티브 SSH (자기 도구로 접속)
풀 정책에서 **"연구자 네이티브 SSH"** 를 켜면(브라우저 SSH와 별개), 연구자가 PuTTY·scp·WinSCP·
VS Code Remote-SSH 로 데스크톱에 평소처럼 붙되 Warpgate를 거친다(대상 IP 숨김, 세션 녹화).
- 포털 **내 자원 > SSH 키 · 접속** 에서 **공개키**를 등록한다(개인키는 올리지 않는다). MOAVI Desk
  클라이언트는 공개키를 자동으로 올리고, `~/.ssh/config` 의 관리 블록(BEGIN/END MOAVI)에 데스크톱별
  `Host moavi-<이름>` 항목을 써 준다. 그 뒤:
  - **VS Code Remote-SSH**: 호스트 목록에서 `moavi-<이름>` 선택.
  - **PuTTY/WinSCP**: 호스트에 Warpgate 주소·포트(기본 2222), 사용자 이름에 `moavi-내아이디:대상이름`(포털의
    "User" 값 복사), 인증은 개인키.
  - 터미널: `ssh moavi-<이름>`, 파일 전송 `scp 파일 moavi-<이름>:` (SFTP 정책·기록 적용).
  - Warpgate는 점프 호스트가 아니라 사용자 이름으로 대상을 고른다(ProxyJump 아님). 엄격한 풀은 셸/
    scp를 막고 브라우저 터미널만 허용하는 편이 안전하다(셸은 유출을 완전히 막지 못함).

**끄기**: `.env` 에서 `VLAB_WARPGATE=0` (또는 줄 삭제) 후 `docker compose up -d --remove-orphans`.
`warpgate-data` 볼륨(설정·세션 녹화)은 남는다.

### 전환(cutover) — 이 제거 커밋의 전제와 롤백
이 커밋은 **전환이 끝난 뒤의 상태**다. 적용 전에 다음이 모두 끝나 있어야 한다:
1. 실클러스터 검증(엔진 `docs/warpgate-gateway.md` 4-3): 브라우저 RDP·네이티브 RDP·네이티브 SSH·
   브라우저 SSH·VNC·세션 녹화 재생·직접 접속 차단·1회용 티켓·비밀번호 비저장·디렉터리 로그인.
2. 엔진의 `/ssh` 제거 커밋(별도)도 같이 적용한다. 엔진은 시작할 때 게이트웨이 카탈로그(Guacamole · RD 게이트웨이)를
   지운다 — 브라우저 RDP 는 보안 게이트웨이뿐이다.
- **롤백**: 이 커밋을 `git revert` 하고 `docker compose up -d` 하면 번들 Guacamole(guacd·guacamole·
  vlab-guac-key·`/guacamole/`)가 돌아온다. 엔진도 게이트웨이 카탈로그가 있던 커밋으로 되돌려야 한다.

## 데스크톱 직접 접속 차단 (Proxmox 보안 그룹)
사용자가 데스크톱 안에서 IP 를 알아내 원격 데스크톱·SSH 로 직접 붙는 길을 막아, 모든 접속이 MOAVI Desk
서버·게이트웨이를 거치게 한다(접속 기록·시간 제한·정책이 항상 적용). VM 밖(하이퍼바이저)에서 걸리므로
VM 안에서 root·관리자여도 끌 수 없다. 설정 예시와 점검법: [proxmox-firewall/README.md](proxmox-firewall/README.md).

## 내장 디렉터리 (AD 가 없는 곳)
기관 AD 가 없으면 설치 묶음의 **Samba AD DC** 를 켜서 포털 계정을 그대로 데스크톱(Windows · Linux) 계정으로 쓴다.
사용자는 포털과 데스크톱에 같은 아이디 · 비밀번호로 로그인하고, 부서는 디렉터리 그룹이 된다.
**기관 AD 가 있으면 켜지 않는다** — 그 AD 를 **운영 > 플랫폼 설정 > 도메인(AD/LDAP)** 에 넣는다(그 설정이 켜져 있으면 내장 DC 는 로그인에 쓰이지 않는다).

### 켜기
```bash
cat >> .env <<'ENV'
VLAB_DIRECTORY=1
VLAB_DIRECTORY_IP=10.20.0.5          # 이 서버의 데스크톱 망 주소 (데스크톱이 DNS · 로그인에 쓰는 주소)
VLAB_DIRECTORY_REALM=moavi.lan       # 도메인 DNS 이름 (바꾸려면 처음 켜기 전에)
VLAB_DIRECTORY_DOMAIN=MOAVI          # NetBIOS 이름 (MOAVI\alice), 15자 이내
VLAB_DIRECTORY_HOSTNAME=dc1          # DC 이름 (dc1.moavi.lan)
# VLAB_DIRECTORY_ADMIN_PASSWORD=...  # 비우면 처음에 만들어 볼륨에 둔다 (아래 "관리자 비밀번호")
# VLAB_DIRECTORY_DNS_FORWARDER=...   # 도메인 밖 이름을 물을 DNS (기본: 도커가 주는 호스트의 DNS)
ENV
docker compose up -d --build
docker compose logs -f vlab-directory     # "starting samba (primary)" 가 나오면 준비됨
```

첫 시작에 도메인을 만들고 `OU=MOAVI` 아래에 `Users` · `Groups` · `Desktops` · `Service` 를 둔다. 엔진 서비스 계정 `vlab-svc` 는
`OU=MOAVI` 만 관리할 수 있고(비밀번호는 `vlab-directory-out` 볼륨에, 엔진은 읽기만), 가입 계정 `vlab-join` 은 `OU=Desktops` 에 컴퓨터만 만들 수 있다.
엔진은 시작할 때 이를 알아채고 **포털 로그인을 내장 DC(LDAPS 636, DC 가 만든 CA 로 인증서 확인)로** 돌린다.
콘솔 **사용자 > 도메인(AD/LDAP)** 맨 위의 **내장 디렉터리** 에서 상태 · 연결 확인 · 지금 맞추기 · 계정 목록을 본다.

- **열 포트 (데스크톱 망 쪽만, `VLAB_DIRECTORY_IP` 에만 묶임)**: 53 tcp/udp(DNS), 88 tcp/udp(Kerberos), 389 tcp/udp(LDAP), 445 tcp(SMB · SYSVOL),
  464 tcp/udp(비밀번호 변경), 636 tcp(LDAPS), 3268 · 3269 tcp(글로벌 카탈로그). 인터넷 쪽에는 절대 열지 않는다.
  `VLAB_DIRECTORY_IP` 를 넣지 않으면 컨테이너가 시작하지 않는다(포트도 127.0.0.1 에만).
- **데스크톱 DNS**: 데스크톱이 DC 를 DNS 로 써야 한다. 데스크톱 망의 DHCP 가 `VLAB_DIRECTORY_IP` 를 DNS 로 주는 것이 가장 좋다.
  아니면 도메인 가입 때 엔진이 데스크톱의 DNS 를 DC 로 바꾼다(설정 "가입할 때 DNS 를 DC 로", 기본 켬).
- **계정**: 포털에서 만들거나(한 명씩 · CSV) 가입을 승인하면 같은 계정이 DC 에 생긴다. 사용 중지 · 삭제 · 부서 이동도 바로 간다.
  켜기 전부터 있던 포털 계정은 **다음 로그인 때** 그 비밀번호로 옮겨진다. 관리자 계정은 포털 계정으로 남는다(DC 가 멈춰도 콘솔에 들어오도록).
- **비밀번호**: 사용자가 정한 비밀번호(가입 · 비밀번호 찾기 · 내 계정)는 그 자리에서 DC 로만 간다. 엔진은 사용자 비밀번호를 저장하지 않는다.
  비밀번호 규칙은 포털의 비밀번호 정책과 DC 의 규칙을 합친 것이다. DC 는 AD 기본 복잡도(대문자 · 소문자 · 숫자 · 기호 중 셋, 아이디 · 이름 포함 금지)를
  켜 두고 만료 · 이력 · 잠금은 꺼 두었다(포털이 따로 한다). 포털 화면이 같은 규칙을 보여 주고 미리 검사하므로 포털이 받은 비밀번호는 DC 도 받는다.

### 데스크톱 도메인 가입
**데스크톱 풀 > 풀 > (풀) > 도메인 가입** 에서 한 대씩 또는 켜진 데스크톱을 한꺼번에 가입시킨다(QEMU 게스트 에이전트 필요).

- **Windows**: `Add-Computer` 로 `OU=Desktops` 에, 이름은 `MD-{vmid}`(설정에서 바꿈). 재시작해야 적용된다("가입 후 재시작" 을 켜면 15초 뒤 재시작).
  `moavi-users` 를 원격 데스크톱 사용자에 넣는다. **템플릿은 반드시 sysprep 으로 일반화**한다(`sysprep /generalize /oobe /shutdown`) —
  일반화하지 않은 설치본을 복제하면 SID · 이름이 같아 가입이 꼬인다. 가입한 데스크톱의 RDP 파일은 `MOAVI\아이디` 로 로그인한다.
- **Linux**: 템플릿에 `realmd sssd adcli` 와 홈 폴더 자동 생성(Ubuntu: `libpam-mkhomedir` / `pam-auth-update`, RHEL 계열: `oddjob-mkhomedir`)을 넣어 둔다.
  엔진이 `realm join` 하고 짧은 이름(`alice`)으로 로그인하게 sssd 를 맞추고 `moavi-users` 만 허용한다.
  uid/gid 는 SSSD id 매핑(계정의 SID 에서 계산, 범위는 sssd.conf 에 고정)이라 모든 데스크톱에서 같고, 공유 저장소(NFS)의 폴더 소유자도 VM 마다 같다.
  가입한 데스크톱에서는 공유 저장소 확인의 LOCAL_ACCOUNT 경고가 사라진다(사용자가 VM 의 `/etc/passwd` 가 아니라 디렉터리에 있으므로).
- 가입 계정 `vlab-join` 의 비밀번호는 엔진이 만들어 DC 에 넣고 엔진 DB 에 봉인한다. 게스트에는 에이전트의 표준 입력으로만 간다.
  **내장 디렉터리 > 디렉터리 구조 · 가입 계정 > 비밀번호 새로 정하기** 로 언제든 바꾼다.

### 인증서 로그인 (포털에서 바로 데스크톱으로)
DC 가 시작할 때마다 로그인 CA · KDC 인증서 · PKINIT 설정을 확인하고 없으면 만든다(`/var/lib/samba/pki`). CA 는 AD 의
`CN=NTAuthCertificates` 에도 올린다 — 도메인 PC 는 그룹 정책으로 이 목록을 받아 오고, 여기 없는 CA 의 인증서로는 로그인하지 않는다.
엔진은 같은 CA 를 처음 한 번 가져와 사용자 인증서를 서명하고 CRL 을 만든다. 데스크톱이 **http(80)** 로 CRL 에 닿아야 한다:
`http://<VLAB_PUBLIC_URL 또는 VLAB_HOSTNAME 의 호스트>[:VLAB_HTTP_PORT]/pki/moavi-logon.crl` (다른 주소면 `.env` 의 `VLAB_LOGON_CRL_URL`).
CA 키는 엔진이 가져갈 때까지만 `vlab-directory-out` 에 두고, 가져가면 DC 가 지운다.
CA 와 KDC 인증서는 30년이라 갱신할 일이 없다(작은 사이트에서 손댈 곳을 없애려는 선택). 자체 CA 를 쓰려면 처음 켜기 전에 `ca.pem` + `ca.key` 를 그 폴더에 둔다.
두 번째 DC 는 첫 DC 의 `ca.pem` · `ca.key` 를 복사해 두면 자기 KDC 인증서를 만든다. 끄기: `VLAB_DIRECTORY_PKINIT=0`.

**고객사 자체 AD 를 쓰면** 자동 로그인 인증서를 발급하지 않는다. 동봉 DC 의 계정(`OU=MOAVI`)과 그 DC 에 가입한 데스크톱만 대상이다.
자체 AD 계정은 지금처럼 데스크톱 로그인 화면에서 비밀번호를 넣는다. 고객사 AD 에 CA 를 올리거나 바꿀 일은 없다.

### 관리자 비밀번호
도메인 `Administrator` 비밀번호는 `.env` 의 `VLAB_DIRECTORY_ADMIN_PASSWORD` 이거나(넣었으면), 처음 만들 때 볼륨에 둔 값이다:
```bash
docker compose exec vlab-directory cat /var/lib/samba/private/vlab-admin-password
```
GPO · DNS 를 관리할 때는 Windows 관리 PC 를 도메인에 가입시키고 RSAT 로 접속한다. `OU=MOAVI` 안의 계정 · 그룹은 엔진이 맞추므로 손으로 바꾸지 않는다
(엔진이 만들지 않은 계정은 건드리지 않는다).

### 이중화 (HA 상대 서버에 두 번째 DC)
MOAVI Desk 서버 이중화를 쓰면 상대 서버에도 DC 를 두어 DC 가 하나 멈춰도 로그인 · 데스크톱 로그인이 된다. 두 DC 는 서로 복제하고,
각 서버의 엔진은 자기 쪽 DC 를 쓴다(엔진의 봉인된 계정과 가입 상태는 HA 동기화로 넘어간다).

1. 두 DC 가 서로의 실제 주소로 닿아야 한다(복제는 RPC 135 + 49152-49200 도 쓴다). **macvlan 으로 DC 마다 데스크톱 망 주소를 주는 방식**을 권한다:
   `docker compose -f docker-compose.yml -f docker-compose.directory-macvlan.yml up -d` (`.env`: `VLAB_DIRECTORY_PARENT`, `VLAB_DIRECTORY_SUBNET`,
   `VLAB_DIRECTORY_GATEWAY`, compose 2.24 이상). macvlan 주소는 호스트 자신에서는 닿지 않는다(엔진은 내부 망으로 닿는다).
2. 상대 서버의 `.env`: 같은 `VLAB_DIRECTORY_REALM` · `VLAB_DIRECTORY_DOMAIN`, 다른 `VLAB_DIRECTORY_HOSTNAME`(예: `dc2`) · `VLAB_DIRECTORY_IP`,
   `VLAB_DIRECTORY_ROLE=replica`, `VLAB_DIRECTORY_PRIMARY_IP=<첫 DC 주소>`, `VLAB_DIRECTORY_ADMIN_PASSWORD=<첫 DC 의 관리자 비밀번호>`.
   첫 시작에 `samba-tool domain join ... DC` 로 합류한다. 상대 서버의 엔진은 `vlab-svc` 비밀번호를 HA 동기화로 받는다.
3. 데스크톱 망 DHCP 에 DNS 를 두 DC 주소로 준다(또는 설정의 "DNS 서버" 에 둘 다).
4. 확인: `docker compose exec vlab-directory samba-tool drs showrepl` — 양쪽 모두 오류 없이 "Last attempt ... was successful".

**한계**: Samba 는 SYSVOL(GPO 파일)을 복제하지 않는다. GPO 를 쓰면 첫 DC 에서 만들고 `/var/lib/samba/sysvol` 을 상대 쪽으로 복사한다(rsync, 바꿀 때마다).
FSMO 역할은 첫 DC 에 있다. 첫 DC 가 오래 멈추면 `samba-tool fsmo seize` 로 넘긴다.

### 백업
`vlab-directory` 볼륨이 도메인 DB 다. `vlab-config` 와 함께 백업한다(엔진 쪽에는 봉인된 가입 계정만 있다).
```bash
docker compose exec vlab-directory samba-tool domain backup offline --targetdir=/var/lib/samba/backup
```

## 웹 IDE (JupyterLab · VS Code)
같은 443 의 `/ide/<세션>/` 경로로 나간다. 더 열 포트는 없고, **vlab-proxy(이 서버) → 데스크톱 · 빌드 VM 의 8890-8989/tcp** 만 열려 있으면 된다
(사용자 PC 에는 열지 않는다).

- 동작: 포털에서 IDE 를 열면 엔진이 게스트 에이전트로 사용자 계정의 `jupyter lab`(VS Code 는 `jupyter server` + jupyter-vscode-proxy 로
  127.0.0.1 의 code-server)을 띄운다. 토큰은 표준입력으로만 넘기고 명령 줄에 남기지 않는다. 엔진은 1분짜리 일회용 링크
  `/ide/<세션>/lab?moavi_ide=…` 를 주고, nginx 는 `/ide/` 의 모든 요청을 엔진 `/api/vlab/ide/auth` 에 먼저 묻는다(auth_request).
  링크 → 그 경로 전용 쿠키(HttpOnly · Secure, 12시간) → 엔진이 VM 주소와 IDE 토큰을 헤더로 답하고, nginx 가 토큰을 붙여 VM 으로 넘긴다.
  링크가 만료되거나 IDE 가 끝났으면 포털(`/?ide=expired`)로 돌아간다.
- 설정은 `deploy/nginx/vlab.conf` 에 들어 있다: `location /ide/`, `location = /_moavi_ide_auth`(internal), 그리고 `/api/` 의
  `proxy_set_header X-Moavi-Ide-Subrequest ""`(사용자가 이 헤더로 엔진 확인 경로를 직접 부르지 못하게). 다른 프록시를 앞에 두면
  `X-Moavi-Ide-Subrequest` 헤더를 밖에서 받지 않게 같은 처리를 한다.
- 템플릿(데스크톱 · 빌드 VM 이미지) 준비 — Linux:
  ```bash
  apt install -y qemu-guest-agent && systemctl enable --now qemu-guest-agent
  python3 -m venv /opt/jupyter && /opt/jupyter/bin/pip install 'jupyterlab>=4' jupyter-server-proxy jupyter-vscode-proxy
  ln -s /opt/jupyter/bin/jupyter /usr/local/bin/jupyter
  curl -fsSL https://code-server.dev/install.sh | sh          # VS Code 를 쓸 때
  ```
  사용자 계정이 VM 안에 있어야 한다(AD/LDAP + SSSD, 공유 저장소와 같은 조건). GPU 작업용으로 NVIDIA 드라이버 · CUDA,
  컨테이너를 쓰면 Docker + NVIDIA Container Toolkit(또는 Podman CDI · Apptainer), conda 는 `/opt/conda` 나 각자의 `~/miniconda3`.
- 풀에서 켜기: 데스크톱 풀 > 풀 > 정책 > 접속 > **웹 IDE**(JupyterLab / VS Code, 유휴 시간). 빌드 팜 풀은 가속 자원 > GPU 작업 › 작업 큐 >
  풀별 GPU 작업 설정에서 VM 당 GPU 장 수 · 종류 · 최대 실행 시간 · 컨테이너 런타임을 정한다.

## 빌드 팜: 결과물 보관 · CI 연동
- **결과물 보관 폴더**: 공유 저장소 루트에 `artifacts` 를 scratch 와 같이 만든다 (`mkdir artifacts && chmod 1777 artifacts`). 엔진이 작업 사용자
  권한으로 `artifacts/<사용자>/<작업 ID>` 를 만들고, 보관 기간이 지난 작업 폴더는 그 사용자의 다음 수집 때 지운다. 큰 결과물(10 MB 넘는 비트스트림 등)을
  콘솔에서 받으려면 엔진 컨테이너에 NAS 관리용 마운트(공유 저장소 설정의 admin_path)가 있어야 한다.
- **CI 연동**: 가속 자원 > 빌드 팜 › CI 연동에서 연결을 만들고 토큰을 CI 비밀 변수 `MOAVI_CI_TOKEN` 에 넣는다. CI 러너 → MOAVI Desk 443 만 열리면 된다.
  호출에는 `X-Requested-With: XMLHttpRequest` 헤더가 꼭 있어야 한다(CSRF 검사). 실행 사용자는 그 빌드 팜 풀의 이용 권한이 있어야 하고, 팀 공용 계정을
  쓰면 편하다. 토큰이 새면 [새 토큰] 또는 [끄기].

## 인증서 바꾸기
정식 인증서(`tls.crt` — 중간 인증서까지 이어 붙인 것, `tls.key`)를 볼륨에 넣고 프록시를 다시 시작한다.

```bash
docker compose cp tls.crt vlab-proxy:/etc/vlab/tls/tls.crt
docker compose cp tls.key vlab-proxy:/etc/vlab/tls/tls.key
docker compose restart vlab-proxy
```

## 업데이트
```bash
cd ~/vlab/makus-vlab && git pull
cd ~/vlab/makus-vlab-console && git pull
cd deploy && docker compose up -d --build
```
설정·DB 는 `vlab-config` 볼륨에 남는다.

## 백업
`vlab-config` 볼륨이 전부다 (DB 와 그 암호화 키가 같이 있어야 복원된다). 내장 디렉터리를 켰으면 `vlab-directory` 볼륨도 (위 "내장 디렉터리 > 백업").

```bash
docker run --rm -v vlab_vlab-config:/data -v "$PWD":/backup alpine \
  tar czf /backup/vlab-config-$(date +%F).tgz -C /data .
```

## 문제 확인
| 증상 | 확인 |
|---|---|
| 로그인 후 저장할 때 `CSRF validation failed` | 프록시가 Host 를 바꾸고 있다. 앞에 다른 프록시(L4/L7)를 두면 원래 Host 를 그대로 넘겨야 한다 |
| 콘솔 화면이 "연결이 끊어졌습니다" | VM 이 켜져 있는지, 엔진 → 노드 8006 이 열려 있는지. `docker compose logs vlab-engine` |
| SPICE 파일이 열리지 않음 | virt-viewer 설치, 사용자 PC → 노드 3128 |
| Warpgate 연결 테스트 실패 | base URL(`https://<호스트>:8888`)·API 토큰이 맞는지, `VLAB_WARPGATE=1` 로 떠 있는지. `docker compose logs warpgate warpgate-setup` (`VLAB_WARPGATE_ADMIN_PASSWORD` 가 없으면 setup 이 멈춘다) |
| Warpgate 연결 뒤 "연결 오류" | Warpgate → 데스크톱 3389/22/VNC 가 닿는지(같은 `vlab` 네트워크·방화벽 relay), RDP 는 데스크톱의 NLA 설정 확인 |
| 웹 IDE 가 포털로 돌아옴(`?ide=expired`) | 링크는 1분 · 한 번만. 포털에서 다시 "열기". IDE 가 유휴 시간으로 꺼졌으면 다시 시작 |
| 웹 IDE 가 502 | vlab-proxy → VM 8890-8989/tcp 가 막혀 있거나 IDE 가 아직 뜨는 중. 가속 자원 > GPU 작업 › 웹 IDE 의 상태 · 오류, VM 의 `~/.moavi/ide-<세션>.log` |
| 웹 IDE "설치돼 있지 않음" | 템플릿에 jupyter(VS Code 는 code-server 도)가 없음 — 위 "템플릿 준비" |
| 내장 디렉터리 컨테이너가 계속 재시작 | `docker compose logs vlab-directory` — `VLAB_DIRECTORY_IP` 가 비었거나, 이름 형식(NetBIOS 15자) 이 틀림. 53 번을 이미 쓰는 서비스(dnsmasq 등)가 그 주소에 있는지 |
| 포털 로그인은 되는데 데스크톱 로그인이 안 됨 | 데스크톱이 도메인에 가입했는지(풀 > 도메인 가입), Windows 는 가입 뒤 재시작했는지, 데스크톱의 DNS 가 DC 인지 |
| 포털 '바로 로그인' 뒤 "사용자 이름 또는 암호가 올바르지 않습니다" | `docker compose logs vlab-directory` 의 `certificate sign-in`·`NTAuth` 줄, 데스크톱 → `http://<콘솔>/pki/moavi-logon.crl` 이 열리는지, 데스크톱 시계가 DC 와 맞는지 |
| 도메인 가입이 NO_DNS | 데스크톱이 DC 를 DNS 로 쓰지 않음 — DHCP 의 DNS 를 DC 로, 또는 내장 디렉터리 설정의 "가입할 때 DNS 를 DC 로" |
| 클러스터 연결 실패 | 엔진 컨테이너에서 노드 8006 접속, 사용자/비밀번호, 인증서 확인 옵션 |

```bash
docker compose logs -f vlab-engine
docker compose logs -f vlab-proxy
```

## 라이선스
엔진은 PegaProx(AGPL-3.0) 기반이다. 엔진 수정본 소스는 https://github.com/dskim1979/makus-vlab 에 공개한다. 콘솔에 고지("Powered by PegaProx")를 유지한다.
