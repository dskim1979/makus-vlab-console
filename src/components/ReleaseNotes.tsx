// A GitHub release's notes (Markdown with ## headings and - lists) as plain headings and lists,
// no HTML from the notes. Used by 설정 > 업데이트 and the portal's client notice.
import type { ReactNode } from 'react';

const inline = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

export function ReleaseNotes({ text, empty }: { text: string; empty?: string }) {
  const lines = (text || '').replace(/\r/g, '').split('\n');
  const out: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`u${out.length}`}>{list.map((x, i) => <li key={i}>{inline(x)}</li>)}</ul>);
    list = [];
  };
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    const h = l.match(/^#{1,6}\s+(.*)$/);
    const li = l.match(/^[-*]\s+(.*)$/);
    if (h) { flush(); out.push(<h4 key={`h${out.length}`}>{inline(h[1])}</h4>); }
    else if (li) list.push(li[1]);
    else { flush(); out.push(<p key={`p${out.length}`}>{inline(l)}</p>); }
  }
  flush();
  return <div className="release-notes">{out.length ? out : <p className="muted">{empty ?? '-'}</p>}</div>;
}

export function fileSize(n: number) {
  if (!n) return '';
  return n >= 1 << 30 ? `${(n / (1 << 30)).toFixed(1)} GB` : `${Math.round(n / (1 << 20))} MB`;
}
