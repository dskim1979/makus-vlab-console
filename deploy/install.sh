#!/usr/bin/env bash
# MOAVI Desk install: asks the address, the ports, the bundled domain and the NTP servers, writes them to .env beside
# this file and starts it (docker compose up -d, with --build when the source is beside it). Run it again to change the address or the
# ports; the domain is fixed once the bundled DC has made it (its database is in vlab_vlab-directory).
# Other .env lines are kept as they are. Non-interactive: ./install.sh --yes takes the defaults / .env.
set -euo pipefail
cd "$(dirname "$0")"
ENV_FILE=.env
YES=0; [ "${1:-}" = "--yes" ] && YES=1

# .env holds passwords and keys (Warpgate, rdpgw, the domain): readable by its owner only. Made under
# sudo, it belongs to the user who ran sudo, so docker compose works for them without sudo too.
if [ ! -e "$ENV_FILE" ]; then
  (umask 077; : > "$ENV_FILE")
  [ -z "${SUDO_UID:-}" ] || chown "$SUDO_UID:${SUDO_GID:-$SUDO_UID}" "$ENV_FILE" 2>/dev/null || true
fi
chmod go-rwx "$ENV_FILE" 2>/dev/null || true
get() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n1; }
put() {   # put KEY VALUE: replace the line or add it
  if grep -q "^$1=" "$ENV_FILE"; then sed -i "s|^$1=.*|$1=$2|" "$ENV_FILE"; else printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE"; fi
}
ask() {   # ask VAR "질문" default
  local v
  if [ "$YES" = 1 ]; then printf -v "$1" '%s' "$3"; return; fi
  read -r -p "$2 [$3]: " v
  printf -v "$1" '%s' "${v:-$3}"
}
port_ok() { [[ "$1" =~ ^[0-9]+$ ]] && [ "$1" -ge 1 ] && [ "$1" -le 65535 ]; }
port_busy() {   # in use by something other than this install's own containers
  command -v ss >/dev/null || return 1
  ss -Hltn "sport = :$1" 2>/dev/null | grep -q . || return 1
  ! docker ps --format '{{.Names}} {{.Ports}}' 2>/dev/null | grep -E "^vlab-" | grep -q ":$1->"
}
first_ip() { hostname -I 2>/dev/null | awk '{print $1}'; }

echo "== MOAVI Desk 설치 설정 (.env) =="
echo "Enter 를 누르면 [ ] 안의 값을 씁니다."
echo

# --- address and ports -------------------------------------------------------------------
ask HOST "사용자가 접속할 주소 (이름 또는 IP)" "$(get VLAB_HOSTNAME || true)"
[ -n "$HOST" ] || HOST=$(first_ip)
[ -n "$HOST" ] || { echo "주소가 비었습니다." >&2; exit 1; }
while :; do
  ask HTTPS "HTTPS 포트 (콘솔 · 포털)" "$(get VLAB_HTTPS_PORT)"; HTTPS=${HTTPS:-443}
  ask HTTP "HTTP 포트 (https 로 넘기기, 로그인 인증서 CRL - 데스크톱 망에서 닿아야 함)" "$(get VLAB_HTTP_PORT)"; HTTP=${HTTP:-80}
  bad=""
  for p in "$HTTPS" "$HTTP"; do port_ok "$p" || bad="$bad $p(1-65535 아님)"; done
  [ "$HTTPS" != "$HTTP" ] || bad="$bad 두 포트가 같음"
  for p in "$HTTPS" "$HTTP"; do port_ok "$p" && port_busy "$p" && bad="$bad $p(다른 프로그램이 사용 중)"; done
  [ -z "$bad" ] && break
  echo "  다시 입력하세요:$bad"
  [ "$YES" = 1 ] && exit 1
done
# Has the bundled DC made its domain? compose makes the vlab-directory volume at every start, the
# directory on or off, so the volume alone says nothing: look for the domain database in it. When it
# cannot be looked at (neither image is here), count it as made - the safe side.
MADE=0
if docker volume inspect vlab_vlab-directory >/dev/null 2>&1; then
  MADE=1
  d_img=$(get VLAB_DIRECTORY_IMAGE); c_img=$(get VLAB_CONSOLE_IMAGE)
  for img in "${d_img:-vlab-directory:dev}" "${c_img:-vlab-console:dev}"; do
    rc=0
    docker run --rm --pull=never --network none --entrypoint test -v vlab_vlab-directory:/v:ro "$img" \
      -e /v/private/sam.ldb >/dev/null 2>&1 || rc=$?
    [ "$rc" = 0 ] && break
    [ "$rc" = 1 ] && { MADE=0; break; }
  done
fi
OLD_HTTP=$(get VLAB_HTTP_PORT); OLD_HTTP=${OLD_HTTP:-80}
if [ "$HTTP" != "$OLD_HTTP" ] && [ "$MADE" = 1 ]; then
  echo "  주의: 내장 도메인의 로그인 인증서에는 HTTP 포트 $OLD_HTTP 이 들어 있습니다."
  echo "  바꾸면 데스크톱 자동 로그인이 멈출 수 있습니다. 바꾸지 않으려면 n 을 입력하세요."
  if [ "$YES" = 1 ]; then HTTP=$OLD_HTTP; else
    read -r -p "  그래도 $HTTP 로 바꿀까요? y/n [n]: " c
    [[ "${c:-n}" =~ ^[yY] ]] || HTTP=$OLD_HTTP
  fi
fi

# --- the bundled domain ------------------------------------------------------------------
DIR_ON=$(get VLAB_DIRECTORY); DIR_ON=${DIR_ON:-0}
REALM=$(get VLAB_DIRECTORY_REALM); REALM=${REALM:-moavi.lan}
NETBIOS=$(get VLAB_DIRECTORY_DOMAIN)
DCIP=$(get VLAB_DIRECTORY_IP)

echo
if [ "$MADE" = 1 ]; then
  echo "내장 도메인: ${REALM} (이미 만들어져 있어 바꿀 수 없습니다)"
else
  d=n; [ "$DIR_ON" = 1 ] && d=y
  ask USE "내장 디렉터리(AD 가 없는 곳)를 쓸까요? y/n" "$d"
  if [[ "$USE" =~ ^[yY] ]]; then
    DIR_ON=1
    echo "  도메인 이름은 처음 시작할 때 만들어지고 그 뒤에는 바꿀 수 없습니다."
    echo "  회사 인터넷 도메인과 겹치지 않는 이름을 고르세요 (예: moavi.lan, corp.lan)."
    while :; do
      ask REALM "  도메인 이름" "$REALM"; REALM=$(printf %s "$REALM" | tr 'A-Z' 'a-z')
      [[ "$REALM" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] && break
      echo "  moavi.lan 처럼 점이 들어간 이름이어야 합니다."; [ "$YES" = 1 ] && exit 1
    done
    def=${NETBIOS:-$(printf %s "${REALM%%.*}" | tr 'a-z' 'A-Z' | cut -c1-15)}
    while :; do
      ask NETBIOS "  짧은 이름 (로그인할 때 NETBIOS\\아이디, 15자 이내)" "$def"; NETBIOS=$(printf %s "$NETBIOS" | tr 'a-z' 'A-Z')
      [[ "$NETBIOS" =~ ^[A-Z][A-Z0-9-]{0,14}$ ]] && break
      echo "  영문자로 시작하는 15자 이내(영문 · 숫자 · -)여야 합니다."; [ "$YES" = 1 ] && exit 1
    done
    def=${DCIP:-$(first_ip)}
    while :; do
      ask DCIP "  이 서버의 데스크톱 망 주소 (데스크톱이 DNS · 로그인에 씀)" "$def"
      [[ "$DCIP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] && break
      echo "  IPv4 주소여야 합니다."; [ "$YES" = 1 ] && exit 1
    done
  else
    DIR_ON=0
  fi
fi

# --- time --------------------------------------------------------------------------------
# NTP servers for the bundled DC and the desktops; later changed in the console (플랫폼 설정 > 시간 동기화),
# which then wins over this value.
echo
while :; do
  ask NTP "NTP 서버 (쉼표로 여러 개, 비우면 나중에 콘솔에서)" "$(get VLAB_NTP_SERVERS)"
  NTP=$(printf %s "$NTP" | tr -d ' ')
  [ -z "$NTP" ] || [[ "$NTP" =~ ^[A-Za-z0-9][A-Za-z0-9.:-]*(,[A-Za-z0-9][A-Za-z0-9.:-]*){0,3}$ ]] && break
  echo "  이름이나 IP를 쉼표로 나눠 4개까지 적습니다 (예: time.example.com,10.0.0.1)."; [ "$YES" = 1 ] && exit 1
done

# --- confirm -----------------------------------------------------------------------------
url="https://$HOST"; [ "$HTTPS" = 443 ] || url="$url:$HTTPS"
echo
echo "== 확인 =="
echo "  접속 주소      $url"
echo "  HTTPS · HTTP   $HTTPS · $HTTP"
if [ "$DIR_ON" = 1 ]; then
  echo "  내장 도메인    $REALM  (${NETBIOS:-MOAVI}\\아이디, DC ${DCIP})"
else
  echo "  내장 도메인    안 씀"
fi
echo "  NTP 서버       ${NTP:-콘솔에서 설정}"
if [ "$YES" != 1 ]; then
  if [ "$DIR_ON" = 1 ] && [ "$MADE" = 0 ]; then
    echo
    echo "  도메인 이름은 나중에 바꿀 수 없습니다. 맞으면 도메인 이름을 한 번 더 입력하세요."
    read -r -p "  도메인 이름: " again
    [ "$(printf %s "$again" | tr 'A-Z' 'a-z')" = "$REALM" ] || { echo "같지 않아 멈춥니다. 아무것도 바꾸지 않았습니다."; exit 1; }
  fi
  read -r -p "이대로 저장하고 시작할까요? y/n [y]: " go
  [[ "${go:-y}" =~ ^[yY] ]] || { echo "멈췄습니다. 아무것도 바꾸지 않았습니다."; exit 0; }
fi

put VLAB_HOSTNAME "$HOST"
put VLAB_HTTPS_PORT "$HTTPS"
put VLAB_HTTP_PORT "$HTTP"
put VLAB_DIRECTORY "$DIR_ON"
put VLAB_NTP_SERVERS "$NTP"
if [ "$DIR_ON" = 1 ] && [ "$MADE" = 0 ]; then
  put VLAB_DIRECTORY_REALM "$REALM"
  put VLAB_DIRECTORY_DOMAIN "$NETBIOS"
  put VLAB_DIRECTORY_IP "$DCIP"
fi
echo ".env 에 저장했습니다."

# The host's own time daemon toward the same NTP servers, so it and the bundled DC's chrony (which sets
# this host's clock once servers are set) do not pull towards different sources. Best effort, quiet.
host_ntp() {
  local list=${1//,/ } f
  [ "$(id -u)" = 0 ] || return 0
  if command -v chronyd >/dev/null 2>&1 && [ -d /etc/chrony ] \
     && { systemctl is-enabled chrony >/dev/null 2>&1 || systemctl is-enabled chronyd >/dev/null 2>&1; }; then
    # chrony on the host: a sources file when it reads sources.d (Debian / Ubuntu), else a conf.d drop-in
    if grep -qs '^sourcedir /etc/chrony/sources.d' /etc/chrony/chrony.conf; then f=/etc/chrony/sources.d/moavi.sources
    else f=/etc/chrony/conf.d/moavi.conf; mkdir -p /etc/chrony/conf.d; fi
    mkdir -p "$(dirname "$f")"
    { for h in $list; do echo "server $h iburst"; done; } > "$f"
    systemctl restart chrony >/dev/null 2>&1 || systemctl restart chronyd >/dev/null 2>&1 || true
    echo "  이 서버의 chrony 도 같은 NTP 서버를 씁니다 ($f)."
  elif [ -x /lib/systemd/systemd-timesyncd ] || [ -x /usr/lib/systemd/systemd-timesyncd ]; then
    mkdir -p /etc/systemd/timesyncd.conf.d
    printf '[Time]\nNTP=%s\n' "$list" > /etc/systemd/timesyncd.conf.d/moavi.conf
    timedatectl set-ntp true >/dev/null 2>&1 || true
    systemctl restart systemd-timesyncd >/dev/null 2>&1 || true
    echo "  이 서버의 systemd-timesyncd 도 같은 NTP 서버를 씁니다."
  fi
} 2>/dev/null
[ -z "$NTP" ] || host_ntp "$NTP" || true

# Build from source only when the engine source sits beside this repo and no ready-made images are set
# in .env (VLAB_ENGINE_IMAGE / VLAB_CONSOLE_IMAGE): a server installed from images has nothing to build.
if [ -d ../../makus-vlab ] && [ -z "$(get VLAB_ENGINE_IMAGE)" ] && [ -z "$(get VLAB_CONSOLE_IMAGE)" ]; then
  docker compose up -d --build
else
  docker compose up -d
fi
echo
echo "완료: $url 로 접속합니다. 설정한 값은 콘솔의 운영 > 플랫폼 설정 > 설치 정보에서 봅니다."
