#!/bin/sh
# vlab-directory start: provision the domain on the first start (or join it as a second DC),
# then run samba in the foreground. Everything lives in /var/lib/samba (the vlab-directory volume);
# /vlab (the vlab-directory-out volume, read-only in the engine) gets what the engine needs:
#   engine-bind   the password of the engine's service account vlab-svc (primary only)
#   ca.pem        the DC's own TLS CA, so the engine checks the LDAPS certificate
#   pki/ca.pem    the certificate sign-in CA (primary only; see setup_pki); pki/ca.key only until
#                 the engine has taken the CA in
#   ntp-state     what chrony does (the NTP servers it follows, chronyc tracking), every minute
#
# Layout the engine relies on (pegaprox/vlab/directory.py):
#   OU=MOAVI,<base>                     vlab-svc has full control here and nowhere else
#     OU=Users     portal accounts      (the only place portal sign-in looks)
#     OU=Groups    moavi-users + one group per department
#     OU=Desktops  joined desktops      vlab-join may create / reset computers here only
#     OU=Service   vlab-svc, vlab-join
set -eu

REALM_LC=$(printf %s "${VLAB_DIRECTORY_REALM:-moavi.lan}" | tr 'A-Z' 'a-z')
REALM=$(printf %s "$REALM_LC" | tr 'a-z' 'A-Z')
DOMAIN=$(printf %s "${VLAB_DIRECTORY_DOMAIN:-MOAVI}" | tr 'a-z' 'A-Z')
HOST=$(printf %s "${VLAB_DIRECTORY_HOSTNAME:-dc1}" | tr 'A-Z' 'a-z')
ROLE=${VLAB_DIRECTORY_ROLE:-primary}
IP=${VLAB_DIRECTORY_IP:-}
FORWARDER=${VLAB_DIRECTORY_DNS_FORWARDER:-127.0.0.11}
STATE=/var/lib/samba
OUT=/vlab
BASE=$(printf %s "$REALM_LC" | sed 's/^/DC=/; s/\./,DC=/g')
MOAVI="OU=MOAVI,$BASE"
OPTS="acl_xattr:security_acl_name=user.NTACL"   # NT ACLs in user.* xattrs: no CAP_SYS_ADMIN needed

log() { echo "vlab-directory: $*"; }
die() { echo "vlab-directory: $*" >&2; exit 1; }

printf %s "$DOMAIN" | grep -Eq '^[A-Z][A-Z0-9-]{0,14}$' || die "VLAB_DIRECTORY_DOMAIN: 1-15 letters, digits or '-' (NetBIOS name), got '$DOMAIN'"
printf %s "$REALM_LC" | grep -Eq '^[a-z0-9-]+(\.[a-z0-9-]+)+$' || die "VLAB_DIRECTORY_REALM: a DNS name like moavi.lan, got '$REALM_LC'"
printf %s "$HOST" | grep -Eq '^[a-z][a-z0-9-]{0,14}$' || die "VLAB_DIRECTORY_HOSTNAME: 1-15 letters, digits or '-', got '$HOST'"
[ "$(printf %s "$REALM_LC" | cut -d. -f1 | tr 'a-z' 'A-Z')" != "$HOST" ] || die "the DC host name must differ from the domain"
[ -n "$IP" ] || die "VLAB_DIRECTORY_IP: the address the desktops reach this DC at (the host's address on the desktop network)"

mkdir -p "$STATE/etc" "$STATE/private" "$OUT"
chmod 755 "$OUT"
# smb.conf lives in the volume, /etc/samba points at it
ln -sfn "$STATE/etc/smb.conf" /etc/samba/smb.conf

secret() {   # a random password the domain's complexity rule accepts
    printf '%s' "$(head -c 24 /dev/urandom | base64 | tr -d '/+=\n' | cut -c1-20)Aa1!"
}

admin_password() {
    f="$STATE/private/vlab-admin-password"
    if [ -n "${VLAB_DIRECTORY_ADMIN_PASSWORD:-}" ]; then
        printf %s "$VLAB_DIRECTORY_ADMIN_PASSWORD"
    elif [ -s "$f" ]; then
        cat "$f"
    else
        [ "$ROLE" = primary ] || die "VLAB_DIRECTORY_ADMIN_PASSWORD: the primary DC's Administrator password is needed to join it"
        p=$(secret); umask 077; printf %s "$p" > "$f"; printf %s "$p"
    fi
}

tune_conf() {   # our [global] lines, written again at every start (idempotent)
    conf="$STATE/etc/smb.conf"
    sed -i '/# vlab begin/,/# vlab end/d; /^[[:space:]]*dns forwarder[[:space:]]*=/d' "$conf"
    awk -v ins="# vlab begin\n\tdns forwarder = $FORWARDER\n\trpc server dynamic port range = 49152-49200\n\tdns update command = /usr/sbin/samba_dnsupdate --use-samba-tool --current-ip=$IP\n\tldap server require strong auth = yes\n\ttls enabled = yes\n\t$OPTS\n# vlab end" \
        '{print} /^\[global\]/{print ins}' "$conf" > "$conf.new" && mv "$conf.new" "$conf"
}

sid_of() {
    ldbsearch -H "$STATE/private/sam.ldb" "(sAMAccountName=$1)" objectSid 2>/dev/null | awk '/^objectSid:/{print $2; exit}'
}

ou_add() { samba-tool ou add "$1" >/dev/null 2>&1 || samba-tool ou create "$1" >/dev/null 2>&1 || true; }

setup_primary() {   # once, after the domain is made; each step may be run again
    log "setting up OU=MOAVI, the service accounts and the domain password rules"
    # complexity stays on (AD's default: three kinds, no account name); the engine reads it and the
    # portal shows and checks the same rule. No expiry, history or lockout here: the portal has its own.
    samba-tool domain passwordsettings set --complexity=on --history-length=0 --min-pwd-length=8 \
        --min-pwd-age=0 --max-pwd-age=0 --account-lockout-threshold=0 >/dev/null
    for ou in "$MOAVI" "OU=Users,$MOAVI" "OU=Groups,$MOAVI" "OU=Desktops,$MOAVI" "OU=Service,$MOAVI"; do ou_add "$ou"; done
    samba-tool group add moavi-users --groupou="OU=Groups,OU=MOAVI" \
        --description="MOAVI Desk: every portal account" >/dev/null 2>&1 || true
    svc=$(secret)
    if samba-tool user show vlab-svc >/dev/null 2>&1; then
        samba-tool user setpassword vlab-svc --newpassword="$svc" >/dev/null
    else
        samba-tool user create vlab-svc "$svc" --userou="OU=Service,OU=MOAVI" \
            --description="MOAVI Desk engine: manages OU=MOAVI" >/dev/null
    fi
    samba-tool user setexpiry vlab-svc --noexpiry >/dev/null
    # the join account; the engine sets its password itself (sealed in its DB) and may renew it
    if ! samba-tool user show vlab-join >/dev/null 2>&1; then
        samba-tool user create vlab-join "$(secret)" --userou="OU=Service,OU=MOAVI" \
            --description="MOAVI Desk: joins desktops to OU=Desktops" >/dev/null
    fi
    samba-tool user setexpiry vlab-join --noexpiry >/dev/null
    s=$(sid_of vlab-svc); j=$(sid_of vlab-join)
    [ -n "$s" ] && [ -n "$j" ] || die "cannot read the SIDs of vlab-svc / vlab-join"
    # vlab-svc: full control of OU=MOAVI and below (users, groups, computers, passwords)
    samba-tool dsacl set -H "$STATE/private/sam.ldb" --objectdn="$MOAVI" --sddl="(A;CI;GA;;;$s)" >/dev/null
    # vlab-join: create / delete computer objects in OU=Desktops, and full control of those computers
    samba-tool dsacl set -H "$STATE/private/sam.ldb" --objectdn="OU=Desktops,$MOAVI" \
        --sddl="(OA;CI;CCDC;bf967a86-0de6-11d0-a285-00aa003049e2;;$j)" >/dev/null
    samba-tool dsacl set -H "$STATE/private/sam.ldb" --objectdn="OU=Desktops,$MOAVI" \
        --sddl="(OA;CIIO;GA;;bf967a86-0de6-11d0-a285-00aa003049e2;$j)" >/dev/null
    umask 022
    printf %s "$svc" > "$OUT/engine-bind.new" && chmod 644 "$OUT/engine-bind.new" && mv "$OUT/engine-bind.new" "$OUT/engine-bind"
    touch "$STATE/private/vlab-setup-done"
}

# --- certificate sign-in (MOAVI Logon: the portal signs a short-lived certificate, the desktop signs
# in with it through PKINIT). Made and checked at every start; each step may be run again.
#   $PKI/ca.pem ca.key     the sign-in CA: signs the KDC certificate here and the users' certificates
#                          in the engine (which takes it from /vlab/pki once, sealed in its DB)
#   $PKI/kdc.pem kdc.key   the KDC certificate: KDC EKU, SAN DNS <host>.<realm> + krbtgt/<REALM>, CDP
#   private/krb5.conf      [kdc] PKINIT lines
#   CN=NTAuthCertificates  the CA in AD: domain members copy it into their NTAuth store by group
#                          policy and refuse a KDC certificate from a CA not there (the CA must be in
#                          the store, or certificate sign-in says "user name or password incorrect")
# Bring your own CA: put ca.pem + ca.key (unencrypted RSA) in /var/lib/samba/pki before the start.
# A second DC has no CA key: copy the primary's ca.pem + ca.key there and it makes its own KDC certificate.
PKI="$STATE/pki"
CA_DAYS=10950             # 30 years: set and forget on a small site (no CA rollover to plan)
KDC_DAYS=10950            # as long as the CA; made again at a start only if missing, changed or broken
KDC_RENEW_DAYS=180        # (or, for a certificate brought from elsewhere, ending sooner than this)
KDC_PARAMS="$PKI/kdc.params"

crl_url() {   # the same address the engine puts in users' certificates (logon_ca.default_crl_url)
    if [ -n "${VLAB_LOGON_CRL_URL:-}" ]; then printf %s "$VLAB_LOGON_CRL_URL"; return 0; fi
    h=${VLAB_PUBLIC_URL:-}; h=${h#*://}; h=${h%%/*}; h=${h##*@}
    case "$h" in
        \[*) h="${h%%]*}]" ;;
        *) h=${h%%:*} ;;
    esac
    [ -n "$h" ] || h=${VLAB_HOSTNAME:-}
    [ -n "$h" ] || return 0
    case "$h" in *:*) case "$h" in \[*) ;; *) h="[$h]" ;; esac ;; esac
    p=${VLAB_HTTP_PORT:-80}   # the console's http port as published on the host
    case "$p" in ''|80) p='' ;; *[!0-9]*) p='' ;; *) p=":$p" ;; esac
    printf 'http://%s%s/pki/moavi-logon.crl' "$h" "$p"
}

engine_ca() {   # is the sign-in CA in the engine yet? same | none | other | away
    python3 - "$PKI/ca.pem" "${VLAB_ENGINE_URL:-http://vlab-engine:5000}/api/vlab/pki/moavi-logon-ca.cer" <<'PY'
import ssl
import sys
import urllib.error
import urllib.request

with open(sys.argv[1]) as f:
    der = ssl.PEM_cert_to_DER_cert(f.read())
try:
    with urllib.request.urlopen(sys.argv[2], timeout=10) as r:
        got = r.read()
except urllib.error.HTTPError as e:
    print('none' if e.code == 404 else 'away')
    sys.exit(0)
except Exception:
    print('away')
    sys.exit(0)
print('same' if got == der else 'other')
PY
}

share_ca_key() {   # the CA key goes to the engine once: shown in /vlab/pki only while the engine has no CA
    said=''
    while :; do
        s=$(engine_ca 2>/dev/null || echo away)
        case "$s" in
            none)
                if [ ! -s "$OUT/pki/ca.key" ]; then
                    # the engine runs as its own user: readable by all, in a volume only the engine mounts
                    cp "$PKI/ca.key" "$OUT/pki/ca.key.new" && chmod 644 "$OUT/pki/ca.key.new" \
                        && mv "$OUT/pki/ca.key.new" "$OUT/pki/ca.key" && log "sign-in CA key shown to the engine until it takes it in"
                fi ;;
            same)
                [ ! -e "$OUT/pki/ca.key" ] || { rm -f "$OUT/pki/ca.key"; log "the engine has the sign-in CA: its key removed from /vlab/pki"; } ;;
            other)
                rm -f "$OUT/pki/ca.key"
                [ "$said" = other ] || log "the engine has another sign-in CA than this DC: certificate sign-in fails until they are the same" ;;
        esac
        said=$s
        sleep 60
    done
}

pki_conf() {   # openssl's sections for the CA and the KDC certificate
    cdp=""
    [ -z "$CRL" ] || cdp="crlDistributionPoints = URI:$CRL"
    cat > "$PKI/openssl.cnf" <<EOF
[req]
distinguished_name = dn
prompt = no
[dn]
CN = unused
[v3_ca]
basicConstraints = critical,CA:TRUE
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
[kdc]
basicConstraints = CA:FALSE
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = 1.3.6.1.5.2.3.5,serverAuth,clientAuth
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
subjectAltName = DNS:$HOST.$REALM_LC,otherName:1.3.6.1.5.2.2;SEQUENCE:kdc_princ
1.3.6.1.4.1.311.20.2 = ASN1:BMPSTRING:DomainController
$cdp
[kdc_princ]
realm = EXP:0,GeneralString:$REALM
principal_name = EXP:1,SEQUENCE:kdc_name
[kdc_name]
name_type = EXP:0,INTEGER:2
name_string = EXP:1,SEQUENCE:kdc_parts
[kdc_parts]
part1 = GeneralString:krbtgt
part2 = GeneralString:$REALM
EOF
}

issue_kdc() {   # a new KDC key and certificate, swapped in only when both are made
    umask 077
    openssl req -new -newkey rsa:2048 -nodes -keyout "$PKI/kdc.key.new" -out "$PKI/kdc.csr" \
            -subj "/CN=$HOST.$REALM_LC" -config "$PKI/openssl.cnf" >/dev/null 2>&1 \
        && openssl x509 -req -in "$PKI/kdc.csr" -CA "$PKI/ca.pem" -CAkey "$PKI/ca.key" \
            -set_serial "0x$(openssl rand -hex 16)" -days "$KDC_DAYS" -sha256 \
            -extfile "$PKI/openssl.cnf" -extensions kdc -out "$PKI/kdc.pem.new" >/dev/null 2>&1 \
        && openssl verify -CAfile "$PKI/ca.pem" "$PKI/kdc.pem.new" >/dev/null 2>&1 \
        || { rm -f "$PKI/kdc.key.new" "$PKI/kdc.pem.new" "$PKI/kdc.csr"; log "could not make the KDC certificate"; umask 022; return 1; }
    mv "$PKI/kdc.key.new" "$PKI/kdc.key" && mv "$PKI/kdc.pem.new" "$PKI/kdc.pem" && rm -f "$PKI/kdc.csr"
    printf %s "$WANT" > "$KDC_PARAMS"
    umask 022
    log "KDC certificate for $HOST.$REALM_LC until $(openssl x509 -enddate -noout -in "$PKI/kdc.pem" | cut -d= -f2)${CRL:+, CRL $CRL}"
}

pkinit_conf() {   # our [kdc] section in samba's krb5.conf (any other [kdc] section is replaced)
    f="$STATE/private/krb5.conf"
    [ -f "$f" ] || return 1
    awk '/^[[:space:]]*\[/ { skip = ($0 ~ /^[[:space:]]*\[kdc\]/) } !skip' "$f" > "$f.new" || return 1
    cat >> "$f.new" <<EOF
[kdc]
	enable-pkinit = yes
	pkinit_identity = FILE:$PKI/kdc.pem,$PKI/kdc.key
	pkinit_anchors = FILE:$PKI/ca.pem
	pkinit_principal_in_certificate = yes
	pkinit_win2k_require_binding = yes
EOF
    mv "$f.new" "$f"
}

publish_ntauth() {   # the CA into CN=NTAuthCertificates (made if missing; the value added if absent)
    python3 - "$PKI/ca.pem" "$STATE/private/sam.ldb" <<'PY'
import ssl
import sys

import ldb
from samba.auth import system_session
from samba.param import LoadParm
from samba.samdb import SamDB

with open(sys.argv[1]) as f:
    der = ssl.PEM_cert_to_DER_cert(f.read())
lp = LoadParm()
lp.load('/etc/samba/smb.conf')
db = SamDB(url=sys.argv[2], session_info=system_session(), lp=lp)
cfg = str(db.get_config_basedn())


def find(dn):
    try:
        return db.search(base=dn, scope=ldb.SCOPE_BASE, attrs=['cACertificate'])[0]
    except ldb.LdbError as e:
        if e.args[0] == ldb.ERR_NO_SUCH_OBJECT:
            return None
        raise


pks = 'CN=Public Key Services,CN=Services,' + cfg
if find(pks) is None:
    db.add({'dn': pks, 'objectClass': 'container', 'cn': 'Public Key Services'})
dn = 'CN=NTAuthCertificates,' + pks
row = find(dn)
if row is None:
    db.add({'dn': dn, 'objectClass': 'certificationAuthority', 'cn': 'NTAuthCertificates',
            'cACertificate': [der], 'authorityRevocationList': [b'\x00'],
            'certificateRevocationList': [b'\x00']})
    print('made')
elif der in [bytes(v) for v in (row.get('cACertificate') or [])]:
    print('present')
else:
    m = ldb.Message()
    m.dn = ldb.Dn(db, dn)
    m['cACertificate'] = ldb.MessageElement([der], ldb.FLAG_MOD_ADD, 'cACertificate')
    db.modify(m)
    print('added')
PY
}

setup_pki() {
    if [ "${VLAB_DIRECTORY_PKINIT:-1}" = 0 ]; then
        log "certificate sign-in off (VLAB_DIRECTORY_PKINIT=0)"; return 0
    fi
    command -v openssl >/dev/null 2>&1 || { log "no openssl in the image"; return 1; }
    mkdir -p "$PKI" && chmod 700 "$PKI"
    CRL=$(crl_url)
    [ -n "$CRL" ] || log "no CRL address (VLAB_LOGON_CRL_URL, VLAB_PUBLIC_URL or VLAB_HOSTNAME): desktops cannot check the KDC certificate"
    WANT="$HOST.$REALM_LC $REALM $CRL"
    pki_conf
    if [ ! -s "$PKI/ca.pem" ]; then
        [ "$ROLE" = primary ] || { log "no sign-in CA in $PKI: copy the primary's ca.pem + ca.key there"; return 1; }
        umask 077
        openssl req -x509 -newkey rsa:3072 -nodes -keyout "$PKI/ca.key" -out "$PKI/ca.pem" -days "$CA_DAYS" -sha256 \
                -subj "/O=$DOMAIN/CN=MOAVI Desk Logon CA" -config "$PKI/openssl.cnf" -extensions v3_ca >/dev/null 2>&1 \
            || { rm -f "$PKI/ca.key" "$PKI/ca.pem"; umask 022; log "could not make the sign-in CA"; return 1; }
        umask 022
        log "made the sign-in CA (30 years)"
    fi
    if [ -s "$PKI/ca.key" ]; then
        if [ ! -s "$PKI/kdc.pem" ] || [ ! -s "$PKI/kdc.key" ] \
                || [ "$(cat "$KDC_PARAMS" 2>/dev/null)" != "$WANT" ] \
                || ! openssl x509 -checkend $((KDC_RENEW_DAYS * 86400)) -noout -in "$PKI/kdc.pem" >/dev/null 2>&1 \
                || ! openssl verify -CAfile "$PKI/ca.pem" "$PKI/kdc.pem" >/dev/null 2>&1; then
            issue_kdc || return 1
        fi
    elif [ -s "$PKI/kdc.pem" ] && [ -s "$PKI/kdc.key" ]; then
        log "no CA key in $PKI: the KDC certificate there is kept as it is (not renewed)"
    else
        log "no CA key and no KDC certificate in $PKI"; return 1
    fi
    pkinit_conf || { log "no krb5.conf to turn PKINIT on in"; return 1; }
    if [ "$ROLE" = primary ]; then
        r=$(publish_ntauth 2>&1) && log "sign-in CA in AD's NTAuth store: $r" \
            || log "could not put the sign-in CA in AD (CN=NTAuthCertificates): $(printf %s "$r" | tail -n 1)"
        # for the engine: the certificate always (it compares it with its own), the key only until the
        # engine has taken it in (share_ca_key asks the engine every minute)
        mkdir -p "$OUT/pki" && chmod 755 "$OUT/pki"
        cp "$PKI/ca.pem" "$OUT/pki/ca.pem.new" && chmod 644 "$OUT/pki/ca.pem.new" && mv "$OUT/pki/ca.pem.new" "$OUT/pki/ca.pem"
        if [ -s "$PKI/ca.key" ]; then
            share_ca_key &
        else
            rm -f "$OUT/pki/ca.key"
        fi
    fi
    log "certificate sign-in (PKINIT) on"
}

if [ ! -f "$STATE/private/sam.ldb" ]; then
    rm -f "$STATE/etc/smb.conf"
    ADMIN_PW=$(admin_password)
    if [ "$ROLE" = primary ]; then
        log "making the domain $REALM ($DOMAIN), DC $HOST.$REALM_LC at $IP"
        samba-tool domain provision --realm="$REALM" --domain="$DOMAIN" --server-role=dc \
            --dns-backend=SAMBA_INTERNAL --use-rfc2307 --host-name="$HOST" --host-ip="$IP" \
            --adminpass="$ADMIN_PW" --option="$OPTS" --option="dns forwarder = $FORWARDER" \
            --targetdir="$STATE" >/dev/null
    elif [ "$ROLE" = replica ]; then
        PRIMARY=${VLAB_DIRECTORY_PRIMARY_IP:-}
        [ -n "$PRIMARY" ] || die "VLAB_DIRECTORY_PRIMARY_IP: the primary DC's address (a second DC joins it)"
        log "joining $REALM as a second DC $HOST.$REALM_LC (primary at $PRIMARY)"
        printf 'nameserver %s\n' "$PRIMARY" > /etc/resolv.conf
        printf '[libdefaults]\n\tdefault_realm = %s\n\tdns_lookup_kdc = true\n' "$REALM" > /etc/krb5.conf
        samba-tool domain join "$REALM_LC" DC --server="$PRIMARY" -U"$DOMAIN\\Administrator" --password="$ADMIN_PW" \
            --dns-backend=SAMBA_INTERNAL --option="$OPTS" --option="netbios name = $(printf %s "$HOST" | tr 'a-z' 'A-Z')" \
            --option="dns forwarder = $FORWARDER" --targetdir="$STATE" >/dev/null
    else
        die "VLAB_DIRECTORY_ROLE: primary or replica, got '$ROLE'"
    fi
    # provision --targetdir writes the conf beside the data: keep it where /etc/samba points
    [ -f "$STATE/etc/smb.conf" ] || die "no smb.conf after provisioning"
fi

tune_conf
if [ "$ROLE" = primary ] && [ ! -f "$STATE/private/vlab-setup-done" ]; then
    setup_primary
fi
setup_pki || log "certificate sign-in (PKINIT) not set up - desktops still sign in with passwords"
cp "$STATE/private/krb5.conf" /etc/krb5.conf 2>/dev/null || true

# the TLS CA samba makes on its first start, for the engine's certificate check
(
    i=0
    while [ $i -lt 120 ]; do
        if [ -s "$STATE/private/tls/ca.pem" ]; then
            cp "$STATE/private/tls/ca.pem" "$OUT/ca.pem.new" && chmod 644 "$OUT/ca.pem.new" && mv "$OUT/ca.pem.new" "$OUT/ca.pem"
            exit 0
        fi
        i=$((i + 1)); sleep 2
    done
    echo "vlab-directory: no TLS CA after 4 minutes - the engine cannot check the certificate" >&2
) &

# The domain's time: members set their clock from the DC (Windows: NT5DS; Kerberos allows 5 minutes,
# certificate sign-in certificates live 5). chrony signs its replies through samba's ntp_signd socket,
# as Windows members require (MS-SNTP). One clock everywhere: the KDC, the engine and the desktops
# all read the host's kernel clock (a container shares it), so chrony serves that clock and, with NTP
# servers set in the console (플랫폼 설정 > 시간 동기화), sets it:
#   no servers   -x: serves the host's clock, never touches it (local stratum 8)
#   servers      no -x, makestep 1 3: disciplines the host's clock from them (needs cap_add SYS_TIME
#                in docker-compose.yml); local stratum 8 stays the fallback while they are away
#   no SYS_TIME  chronyd will not start without -x: back to -x on the local clock only, said in the
#                log and in ntp-state (mode=fallback) - still one clock, just not the NTP servers'
# ntp_follow asks the engine for the servers every minute over the compose network and writes what
# chrony does to /vlab/ntp-state for the console.
ENGINE_URL=${VLAB_ENGINE_URL:-http://vlab-engine:5000}
CHRONY_CONF=/etc/chrony/chrony.conf
CHRONY_PID=/run/chrony/chronyd.pid
NTP_MODE=serve

ntp_conf() {   # chrony.conf with these servers ("" = the host's clock only)
    {
        for h in $1; do echo "server $h iburst"; done
        [ -z "$1" ] || echo "makestep 1 3"
        echo "local stratum 8"
        echo "allow all"
        echo "ntpsigndsocket $SIGND"
        echo "driftfile /var/lib/chrony/chrony.drift"
        echo "pidfile $CHRONY_PID"
    } > "$CHRONY_CONF.new" && mv "$CHRONY_CONF.new" "$CHRONY_CONF"
}

ntp_servers() {   # the console's NTP servers, space separated; "none" when off, "away" when the engine does not answer
    python3 - "$ENGINE_URL/api/vlab/ntp/servers" <<'PY'
import re, sys, urllib.request
try:
    with urllib.request.urlopen(sys.argv[1], timeout=10) as r:
        body = r.read(4096).decode('ascii', 'replace')
except Exception:
    print('away')
    sys.exit(0)
ok = [h for h in body.split() if re.fullmatch(r'[A-Za-z0-9.:-]{1,253}', h) and not h.startswith('-')][:4]
print(' '.join(ok) if ok else 'none')
PY
}

alive() {   # alive <pid>: running, not a zombie (samba as PID 1 never reaps what it did not start)
    [ -n "$1" ] && [ -r "/proc/$1/stat" ] && ! grep -q ') Z ' "/proc/$1/stat" 2>/dev/null
}

chrony_stop() {
    p=$(cat "$CHRONY_PID" 2>/dev/null || true)
    if [ -n "$p" ]; then
        kill "$p" 2>/dev/null || true
        i=0
        while [ $i -lt 20 ] && alive "$p"; do i=$((i + 1)); sleep 0.5; done
    fi
    rm -f "$CHRONY_PID"   # a stale pid file (a zombie's) stops the next chronyd from starting
}

CHRONY_ERR=''
chrony_up() {   # chronyd [-x] started and still running two seconds later; its error in CHRONY_ERR
    rm -f "$CHRONY_PID"
    CHRONY_ERR=$(chronyd "$@" -f "$CHRONY_CONF" 2>&1) || { CHRONY_ERR=${CHRONY_ERR:-chronyd exited}; return 1; }
    sleep 2
    alive "$(cat "$CHRONY_PID" 2>/dev/null)" && return 0
    CHRONY_ERR=${CHRONY_ERR:-chronyd stopped right after starting}
    return 1
}

chrony_start() {   # chrony_start "<servers>": sets NTP_MODE serve | discipline | fallback
    chrony_stop
    ntp_conf "$1"
    if [ -z "$1" ]; then
        NTP_MODE=serve
        chrony_up -x
        return
    fi
    if chrony_up; then
        NTP_MODE=discipline
        return 0
    fi
    # could not set the clock (no SYS_TIME: an older docker-compose.yml) or another start error:
    # the local clock only, never set - and the reason in the log
    log "NTP: chronyd did not start to follow $1 ($(printf %s "$CHRONY_ERR" | tr '\n' ' ' | cut -c1-200)) - serving the host's clock"
    chrony_stop
    ntp_conf ""
    NTP_MODE=fallback
    chrony_up -x
}

ntp_state() {   # what chrony does now, for the engine (read-only there)
    t=$(chronyc -n -c tracking 2>/dev/null | head -n1 || true)
    {
        echo "servers=$1"
        echo "mode=$NTP_MODE"
        echo "tracking=$t"
        echo "at=$(date +%s)"
    } > "$OUT/ntp-state.new" && chmod 644 "$OUT/ntp-state.new" && mv "$OUT/ntp-state.new" "$OUT/ntp-state"
}

ntp_follow() {
    have=''
    while :; do
        s=$(ntp_servers 2>/dev/null || echo away)
        if [ "$s" != away ]; then
            [ "$s" != none ] || s=''
            if [ "$s" != "$have" ]; then
                if chrony_start "$s"; then
                    log "NTP: $NTP_MODE ${s:-(no servers: the host clock as it is)}"
                else
                    log "NTP: chronyd did not start again"
                fi
                have=$s
            fi
        fi
        ntp_state "$have" 2>/dev/null || true
        sleep 60
    done
}

if command -v chronyd >/dev/null 2>&1; then
    SIGND="$STATE/ntp_signd"
    mkdir -p "$SIGND"
    chgrp _chrony "$SIGND" 2>/dev/null && chmod 750 "$SIGND"
    mkdir -p /run/chrony /var/lib/chrony
    ntp_conf ""
    chrony_up -x && log "NTP on 123/udp (signed for domain members)" || log "NTP not started: $CHRONY_ERR"
    ( set +e; ntp_follow ) &
fi

log "starting samba ($ROLE)"
exec samba --foreground --no-process-group --debug-stdout
