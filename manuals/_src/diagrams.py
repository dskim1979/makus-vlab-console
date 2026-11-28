# -*- coding: utf-8 -*-
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.util import Inches, Pt
from kit import F_BOLD, F_SEMI, F_REG, rgb


def arrow(d, s, x1, y1, x2, y2, color, w=2.0, dash=False):
    c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = rgb(color)
    c.line.width = Pt(w)
    ln = c.line._get_or_add_ln()
    from lxml import etree
    tail = etree.SubElement(ln, '{http://schemas.openxmlformats.org/drawingml/2006/main}tailEnd')
    tail.set('type', 'triangle')
    if dash:
        pd = etree.SubElement(ln, '{http://schemas.openxmlformats.org/drawingml/2006/main}prstDash')
        pd.set('val', 'dash')
        ln.remove(pd)
        ln.insert(0, pd) if False else None
    return c


def box(d, s, x, y, w, h, title, lines, fill, line, tcolor, scolor, tsize=15, ssize=11):
    d.rect(s, x, y, w, h, fill=fill, line=line, lw=1.25)
    d.text(s, x + 0.15, y + 0.12, w - 0.3, 0.35, title, tsize, font=F_SEMI, color=tcolor)
    if lines:
        d.text(s, x + 0.15, y + 0.5, w - 0.3, h - 0.55, lines, ssize, color=scolor, spacing=1.1)


def architecture(d, s, y0=1.95, dark=False):
    """User PC -> MOAVI Desk server (containers) -> Proxmox VE cluster."""
    if dark:
        card, line, tc, sc, acc, acc2, inner = '#15243A', '#2B3D57', '#FFFFFF', '#D5DEE9', '#2DD4BF', '#FBBF24', '#0F2E35'
    else:
        card, line, tc, sc, acc, acc2, inner = '#FFFFFF', '#CBD5E1', '#0F172A', '#334155', '#0F7B73', '#C2410C', '#ECFDF9'
    # users
    box(d, s, 0.55, y0 + 0.9, 2.5, 2.6, '사용자 PC', '브라우저\nWindows · macOS · Android\n전용 클라이언트\n실습실 PC (키오스크)', card, line, tc, sc)
    # server
    d.rect(s, 3.75, y0, 5.2, 4.55, fill=card, line=acc, lw=1.75)
    d.text(s, 3.95, y0 + 0.12, 4.8, 0.35, 'MOAVI Desk 서버 (docker compose)', 15, font=F_SEMI, color=tc)
    items = [('vlab-proxy', '콘솔 · 포털 화면, HTTPS 443'),
             ('vlab-engine', '정책 · 권한 · 배포 · 1회용 티켓'),
             ('Warpgate', '보안 게이트웨이 · 세션 녹화'),
             ('rdpgw', 'RD 게이트웨이 · 장치 연결'),
             ('vlab-directory', '내장 AD (선택)')]
    for i, (n, dsc) in enumerate(items):
        yy = y0 + 0.6 + i * 0.76
        d.rect(s, 3.95, yy, 4.8, 0.64, fill=inner, line=line)
        d.text(s, 4.1, yy + 0.1, 1.7, 0.45, n, 12, font=F_SEMI, color=acc, anchor='m')
        d.text(s, 5.85, yy + 0.1, 2.85, 0.45, dsc, 11, color=tc, anchor='m')
    # cluster
    d.rect(s, 9.65, y0, 3.15, 4.55, fill=card, line=line, lw=1.25)
    d.text(s, 9.85, y0 + 0.12, 2.8, 0.35, 'Proxmox VE 클러스터', 15, font=F_SEMI, color=tc)
    for i, n in enumerate(['데스크톱 VM (Windows)', '데스크톱 VM (Linux)', 'GPU · FPGA 카드', 'PBS 백업 · HA']):
        yy = y0 + 0.6 + i * 0.9
        d.rect(s, 9.85, yy, 2.75, 0.72, fill=inner, line=line)
        d.text(s, 9.95, yy + 0.12, 2.55, 0.5, n, 12, color=tc, anchor='m', align='c')
    arrow(d, s, 3.05, y0 + 2.2, 3.75, y0 + 2.2, acc, 2.5)
    d.text(s, 2.98, y0 + 1.75, 0.9, 0.3, '443', 11, font=F_SEMI, color=acc, align='c')
    arrow(d, s, 8.95, y0 + 1.6, 9.65, y0 + 1.6, acc, 2.5)
    d.text(s, 8.85, y0 + 1.15, 0.95, 0.3, 'RDP', 11, font=F_SEMI, color=acc, align='c')
    arrow(d, s, 8.95, y0 + 3.1, 9.65, y0 + 3.1, sc, 1.5)
    d.text(s, 8.85, y0 + 2.65, 0.95, 0.3, 'API 8006', 10, font=F_SEMI, color=sc, align='c')
