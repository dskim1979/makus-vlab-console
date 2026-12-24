#!/bin/sh
# First start without a certificate: make a self-signed one so the console comes up on HTTPS.
# Mount your own as /etc/vlab/tls/tls.crt + tls.key to replace it.
# The one made here is made again when VLAB_HOSTNAME changes (install.sh changes the address) or
# when it has less than 30 days left. A certificate put there by hand is never touched: .self-signed
# holds the fingerprint of the one made here.
set -e
CRT=/etc/vlab/tls/tls.crt
KEY=/etc/vlab/tls/tls.key
MARK=/etc/vlab/tls/.self-signed
CN="${VLAB_HOSTNAME:-vlab.local}"

fingerprint() { openssl x509 -noout -fingerprint -sha256 -in "$CRT" 2>/dev/null | cut -d= -f2; }

if [ -s "$CRT" ] && [ -s "$KEY" ]; then
  fp=$(fingerprint)
  if [ ! -f "$MARK" ] && [ -n "$fp" ]; then
    # made here before the mark existed: self-signed with nothing but a CN
    s=$(openssl x509 -noout -subject -nameopt RFC2253 -in "$CRT" 2>/dev/null | sed 's/^subject=//')
    i=$(openssl x509 -noout -issuer -nameopt RFC2253 -in "$CRT" 2>/dev/null | sed 's/^issuer=//')
    case "$s" in
      CN=*,*|*\\*) ;;
      CN=*) [ "$s" != "$i" ] || printf '%s %s\n' "$fp" "${s#CN=}" > "$MARK" ;;
    esac
  fi
  if [ -n "$fp" ] && [ -f "$MARK" ] && [ "$(cut -d' ' -f1 "$MARK")" = "$fp" ]; then
    if [ "$(cut -d' ' -f2- "$MARK")" != "$CN" ]; then
      echo "vlab: VLAB_HOSTNAME is now ${CN} - making the self-signed certificate again"
      rm -f "$CRT" "$KEY"
    elif ! openssl x509 -checkend $((30 * 86400)) -noout -in "$CRT" >/dev/null 2>&1; then
      echo "vlab: the self-signed certificate ends within 30 days - making it again"
      rm -f "$CRT" "$KEY"
    fi
  fi
fi

if [ ! -s "$CRT" ] || [ ! -s "$KEY" ]; then
  # an address as the host name gets an IP entry: Windows (mstsc, the RD Gateway) checks it
  case "$CN" in
    *[!0-9.]*) SAN="DNS:${CN}" ;;
    *) SAN="IP:${CN}" ;;
  esac
  echo "vlab: no TLS certificate found - creating a self-signed one for ${CN}"
  openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
    -subj "/CN=${CN}" -addext "subjectAltName=${SAN}" \
    -keyout "$KEY" -out "$CRT" >/dev/null 2>&1
  chmod 600 "$KEY"
  printf '%s %s\n' "$(fingerprint)" "$CN" > "$MARK"
fi

# https on another port than 443 (VLAB_HTTPS_PORT in .env): the redirect from http goes there
P="${VLAB_HTTPS_PORT:-443}"
case "$P" in
  ''|*[!0-9]*|443) ;;
  *) sed -i "s|return 301 https://\$host\$request_uri;|return 301 https://\$host:${P}\$request_uri;|" /etc/nginx/conf.d/default.conf
     echo "vlab: http redirects to https port ${P}" ;;
esac

# a host with IPv6 turned off in the kernel (ipv6.disable=1): nginx cannot open [::] and would not start
if [ ! -f /proc/net/if_inet6 ]; then
  sed -i '/^[[:space:]]*listen \[::\]:/d' /etc/nginx/conf.d/default.conf
  echo "vlab: no IPv6 on this host - listening on IPv4 only"
fi
