import { adminApi } from '../../api/admin';
import type { InstallInfo } from '../../api/types';
import { LoadState } from '../../components/LoadState';
import { useLoad } from '../../components/useLoad';
import { SettingsSection, SettingsShell, SettingsStatus } from '../../components/SettingsShell';
import { useI18n } from '../../i18n';

// 운영 > 플랫폼 설정 > 설치 정보: the address, ports and bundled domain the install was set up with
// (deploy/install.sh writes them to the .env). Shown only: Docker publishes the ports on the host and the
// DC makes the domain on its first start, so they change on the server, the domain only before that start.

export function InstallInfoPage() {
  const s = useLoad(adminApi.install);
  return <LoadState value={s} retry={s.reload}>{(v) => <InstallInfoView v={v} />}</LoadState>;
}

function InstallInfoView({ v }: { v: InstallInfo }) {
  const { pick } = useI18n();
  const L = (ko: string, en: string) => pick({ ko, en });
  const sections = [{ id: 'address', title: L('주소 · 포트', 'Address and ports') }, { id: 'domain', title: L('내장 도메인', 'Bundled domain') }];
  const wg = v.warpgate;
  return (
    <div className="settings sform">
      <SettingsShell sections={sections}
        status={(
          <SettingsStatus items={[
            { label: L('접속 주소', 'Address'), value: v.url },
            { label: 'HTTPS · HTTP', value: `${v.ports.https} · ${v.ports.http}` },
            { label: L('내장 도메인', 'Bundled domain'), value: v.directory.on ? v.directory.realm : L('안 씀', 'Off'), tone: v.directory.on ? 'ok' : 'off' },
          ]} />
        )}>
        <SettingsSection id="address" title={L('주소 · 포트', 'Address and ports')}
          desc={L('설치할 때 정한 값입니다. 서버의 .env에서 바꿉니다.', 'Set at install. Changed in the server .env.')}>
          <dl className="kv">
            <dt>{L('접속 주소', 'Address')}</dt><dd><code>{v.url}</code></dd>
            <dt>HTTPS</dt><dd>{v.ports.https} <span className="muted">VLAB_HTTPS_PORT</span></dd>
            <dt>HTTP</dt><dd>{v.ports.http} <span className="muted">VLAB_HTTP_PORT · {v.directory.on
              ? L('로그인 인증서에 들어가 처음 설치 때 정함', 'in the sign-in certificates, set at the first install')
              : L('https로 넘기기', 'redirect to https')}</span></dd>
            <dt>CRL</dt><dd><code>{v.crl_url || '-'}</code></dd>
            <dt>{L('보안 게이트웨이', 'Gateway')}</dt>
            <dd>{wg.on ? `${L('관리', 'Admin')} ${wg.http} · RDP ${wg.rdp} · SSH ${wg.ssh} · VNC ${wg.vnc}` : L('안 씀', 'Off')}</dd>
            <dt>NTP</dt>
            <dd>{v.ntp_servers?.length ? <code>{v.ntp_servers.join(', ')}</code> : L('안 씀', 'Off')} <span className="muted">{L('시간 동기화에서 바꿈', 'changed in Time sync')}</span></dd>
          </dl>
          <details className="small">
            <summary>{L('바꾸는 방법', 'How to change')}</summary>
            <p>{L('서버에서 설치 폴더(deploy)로 가서 install.sh를 다시 실행하거나, .env의 값을 고친 뒤 다음을 실행합니다. 바꾸는 동안 접속이 잠깐 끊깁니다.',
              'On the server, run install.sh again in deploy, or edit .env and run the command below. Connections drop for a moment.')}</p>
            <pre><code>docker compose up -d</code></pre>
          </details>
        </SettingsSection>

        <SettingsSection id="domain" title={L('내장 도메인', 'Bundled domain')}
          desc={L('처음 설치할 때만 정할 수 있습니다.', 'Chosen at the first install only.')}>
          {v.directory.on ? (
            <dl className="kv">
              <dt>{L('도메인', 'Domain')}</dt><dd><code>{v.directory.realm}</code></dd>
              <dt>NetBIOS</dt><dd><code>{v.directory.domain}</code> <span className="muted">{v.directory.domain}\alice</span></dd>
              <dt>DC</dt><dd><code>{v.directory.fqdn}</code>{v.directory.ip && <span className="muted"> · {v.directory.ip}</span>}</dd>
            </dl>
          ) : <p className="muted">{L('내장 디렉터리를 쓰지 않습니다.', 'The bundled directory is off.')}</p>}
          <details className="small">
            <summary>{L('왜 못 바꾸나요', 'Why it cannot change')}</summary>
            <p>{L('도메인은 DC를 처음 켤 때 만들어지고, 이름을 바꾸는 기능이 없습니다. 다른 이름을 쓰려면 도메인을 새로 만들어야 하며, 이때 디렉터리 계정과 데스크톱 가입, 로그인 인증서를 모두 다시 만듭니다.',
              'The domain is made when the DC first starts and cannot be renamed. Another name means a new domain: directory accounts, desktop joins and sign-in certificates are all made again.')}</p>
          </details>
        </SettingsSection>
      </SettingsShell>
    </div>
  );
}
