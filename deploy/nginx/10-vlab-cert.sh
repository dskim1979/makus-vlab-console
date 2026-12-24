#!/bin/sh
# First start without a certificate: make a self-signed one so the console comes up on HTTPS.
# Mount your own as /etc/vlab/tls/tls.crt + tls.key to replace it.
set -e
CRT=/etc/vlab/tls/tls.crt
KEY=/etc/vlab/tls/tls.key
if [ ! -s "$CRT" ] || [ ! -s "$KEY" ]; then
  CN="${VLAB_HOSTNAME:-vlab.local}"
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
