# -*- coding: utf-8 -*-
"""Slide kit shared by the three MOAVI Desk documents (python-pptx)."""
import os
from PIL import Image
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HERE, 'img')

F_REG = 'Paperlogy 4 Regular'
F_MED = 'Paperlogy 5 Medium'
F_SEMI = 'Paperlogy 6 SemiBold'
F_BOLD = 'Paperlogy 8 ExtraBold'
F_CODE = 'Consolas'


def rgb(h):
    h = h.lstrip('#')
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


LIGHT = dict(bg='#F6F8FB', text='#0F172A', sub='#334155', accent='#0F7B73', accent2='#C2410C',
             line='#CBD5E1', card='#FFFFFF', foot='#475569', tipbg='#ECFDF9', tipline='#0F7B73',
             warnbg='#FFF4E5', warnline='#C2410C', th='#0F7B73', tr1='#FFFFFF', tr2='#EEF2F6', ttext='#0F172A')
DARK = dict(bg='#0D1828', text='#FFFFFF', sub='#D5DEE9', accent='#2DD4BF', accent2='#FBBF24',
            line='#2B3D57', card='#15243A', foot='#A9B6C8', tipbg='#113B3A', tipline='#2DD4BF',
            warnbg='#3A2A10', warnline='#FBBF24', th='#0F766E', tr1='#15243A', tr2='#1B2D47', ttext='#F1F5F9')


# Popups (crop to the dialog) and admin pages (crop off the side menu, top bar and notice).
CROPS = {
    'pool-net-iso.png': (353, 51, 1073, 849),
    'net-rules.png': (353, 160, 1073, 740),
    'pool-auto-signin.png': (353, 92, 1073, 808),
    'device-route-policy.png': (353, 17, 1073, 883),
    'net-map-diagram.png': (242, 180, 1400, 900),
    'pool-policy.png': (353, 0, 1073, 900),
    'device-route-cert.png': (423, 253, 1003, 647),
}
NO_CROP = {'gateway-routes.png', 'portal.png', 'portal-rdp.png', 'portal-pools.png', 'portal-notices.png',
           'portal-resources.png', 'portal-data.png', 'portal-reserve.png', 'portal-lab-install.png',
           'portal-accel-booking.png', 'login.png', 'signup.png', 'forgot-password.png', 'kiosk.png',
           'my-account.png', 'reserve-new.png', 'device-route-cert.png'}


def auto_crop(name, iw, ih):
    if name in CROPS:
        return CROPS[name]
    if name in NO_CROP or name.startswith(('client-', 'msi-')):
        return None
    if (iw, ih) == (1440, 900):
        return trim_bottom(name, (228, 88, 1425, 900))
    if (iw, ih) == (1600, 1000):
        return trim_bottom(name, (240, 90, 1600, 1000))
    return None


def trim_bottom(name, box, keep=0.45):
    """Cut the empty page background under the content (at least `keep` of the height stays)."""
    im = Image.open(os.path.join(IMG, name)).convert('RGB').crop(box)
    w, h = im.size
    bg = im.getpixel((w - 3, h - 3))
    px = im.load()
    last = int(h * keep)
    for y in range(h - 1, last, -1):
        row_diff = 0
        for x in range(0, w, 4):
            p = px[x, y]
            if abs(p[0] - bg[0]) + abs(p[1] - bg[1]) + abs(p[2] - bg[2]) > 24:
                row_diff += 1
                if row_diff > 3:
                    break
        if row_diff > 3:
            last = y
            break
    return (box[0], box[1], box[2], min(box[3], box[1] + last + 24))


class Deck:
    def __init__(self, theme, footer):
        self.p = Presentation()
        self.p.slide_width = Inches(13.333)
        self.p.slide_height = Inches(7.5)
        self.t = theme
        self.footer = footer
        self.n = 0

    # ---------- primitives ----------
    def new(self, footer=True):
        s = self.p.slides.add_slide(self.p.slide_layouts[6])
        self.n += 1
        bg = s.background.fill
        bg.solid()
        bg.fore_color.rgb = rgb(self.t['bg'])
        if footer:
            self.text(s, 0.55, 7.0, 9, 0.3, self.footer, 10, color=self.t['foot'])
            self.text(s, 11.8, 7.0, 1.0, 0.3, str(self.n), 10, color=self.t['foot'], align='r')
        return s

    def rect(self, s, x, y, w, h, fill=None, line=None, lw=1.0, shape=MSO_SHAPE.RECTANGLE, radius=None):
        r = s.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
        if fill:
            r.fill.solid()
            r.fill.fore_color.rgb = rgb(fill)
        else:
            r.fill.background()
        if line:
            r.line.color.rgb = rgb(line)
            r.line.width = Pt(lw)
        else:
            r.line.fill.background()
        r.shadow.inherit = False
        if radius is not None and shape == MSO_SHAPE.ROUNDED_RECTANGLE:
            r.adjustments[0] = radius
        return r

    def text(self, s, x, y, w, h, content, size=14, font=F_REG, color=None, align='l', anchor='t',
             spacing=1.15, bold_font=None):
        """content: str (\n = new paragraph) or list of paragraphs; a paragraph may be a list of
        (text, font, color) runs."""
        tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
        tf = tb.text_frame
        tf.word_wrap = True
        tf.margin_left = tf.margin_right = Emu(0)
        tf.margin_top = tf.margin_bottom = Emu(0)
        tf.vertical_anchor = {'t': MSO_ANCHOR.TOP, 'm': MSO_ANCHOR.MIDDLE, 'b': MSO_ANCHOR.BOTTOM}[anchor]
        paras = content.split('\n') if isinstance(content, str) else content
        for i, para in enumerate(paras):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            p.alignment = {'l': PP_ALIGN.LEFT, 'c': PP_ALIGN.CENTER, 'r': PP_ALIGN.RIGHT}[align]
            p.line_spacing = spacing
            runs = [(para, font, color)] if isinstance(para, str) else para
            for rt in runs:
                t, f, c = (rt + (None, None))[:3] if isinstance(rt, tuple) else (rt, None, None)
                r = p.add_run()
                r.text = t
                r.font.size = Pt(size)
                r.font.name = f or font
                r.font.color.rgb = rgb(c or color or self.t['text'])
        return tb

    def image(self, s, name, x, y, w, h, border=True, align='c', crop=None):
        path = os.path.join(IMG, name)
        im = Image.open(path)
        iw, ih = im.size
        if crop is None:
            crop = auto_crop(name, iw, ih)
        elif crop is False:
            crop = None
        if crop:
            l, t_, r_, b_ = crop
            cw, ch = r_ - l, b_ - t_
        else:
            cw, ch = iw, ih
        scale = min(w / cw, h / ch)
        pw, ph = cw * scale, ch * scale
        px = x + (w - pw) / 2 if align == 'c' else (x if align == 'l' else x + w - pw)
        py = y + (h - ph) / 2
        pic = s.shapes.add_picture(path, Inches(px), Inches(py), Inches(pw), Inches(ph))
        if crop:
            pic.crop_left = l / iw
            pic.crop_top = t_ / ih
            pic.crop_right = (iw - r_) / iw
            pic.crop_bottom = (ih - b_) / ih
        if border:
            pic.line.color.rgb = rgb(self.t['line'])
            pic.line.width = Pt(0.75)
        return (px, py, pw, ph)

    def caption(self, s, x, y, w, txt, align='c'):
        self.text(s, x, y, w, 0.3, txt, 11, color=self.t['sub'], align=align)

    def code(self, s, x, y, w, h, lines, size=11):
        self.rect(s, x, y, w, h, fill='#0B1220', line='#1E293B')
        self.text(s, x + 0.2, y + 0.15, w - 0.4, h - 0.3, lines, size, font=F_CODE, color='#E2E8F0', spacing=1.05)

    def note(self, s, x, y, w, h, label, body, kind='tip'):
        bg, ln = (self.t['tipbg'], self.t['tipline']) if kind == 'tip' else (self.t['warnbg'], self.t['warnline'])
        self.rect(s, x, y, w, h, fill=bg, line=ln, lw=1)
        self.text(s, x + 0.18, y + 0.14, 0.6, h - 0.2, label, 12, font=F_SEMI, color=ln)
        self.text(s, x + 0.75, y + 0.14, w - 0.93, h - 0.2, body, 12, color=self.t['text'])

    def table(self, s, x, y, w, rows, col_w=None, size=11, row_h=0.36, head=True, hl_col=None):
        nr, nc = len(rows), len(rows[0])
        shp = s.shapes.add_table(nr, nc, Inches(x), Inches(y), Inches(w), Inches(row_h * nr))
        tbl = shp.table
        if col_w:
            tot = sum(col_w)
            for i, cw in enumerate(col_w):
                tbl.columns[i].width = Inches(w * cw / tot)
        for r in range(nr):
            tbl.rows[r].height = Inches(row_h)
            for c in range(nc):
                cell = tbl.cell(r, c)
                cell.margin_left = cell.margin_right = Inches(0.08)
                cell.margin_top = cell.margin_bottom = Inches(0.04)
                cell.vertical_anchor = MSO_ANCHOR.MIDDLE
                is_head = head and r == 0
                fill = self.t['th'] if is_head else (self.t['tr1'] if r % 2 else self.t['tr2'])
                if hl_col is not None and c == hl_col and not is_head:
                    fill = '#0E4F4A' if self.t is DARK else '#DDF5F1'
                cell.fill.solid()
                cell.fill.fore_color.rgb = rgb(fill)
                tf = cell.text_frame
                tf.word_wrap = True
                val = rows[r][c]
                lines = val.split('\n')
                for i, ln in enumerate(lines):
                    p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
                    rr = p.add_run()
                    rr.text = ln
                    rr.font.size = Pt(size)
                    if is_head:
                        rr.font.name = F_SEMI
                        rr.font.color.rgb = rgb('#FFFFFF')
                    else:
                        rr.font.name = F_SEMI if c == 0 else F_REG
                        rr.font.color.rgb = rgb(self.t['ttext'])
        return shp

    def save(self, path):
        self.p.save(path)


# ---------- manual-style slides (light) ----------
class Manual(Deck):
    def __init__(self, footer, doc_title):
        super().__init__(LIGHT, footer)
        self.doc_title = doc_title
        self.chapter = ''

    def new(self, footer=True):
        s = super().new(footer)
        self.rect(s, 0, 0, 13.333, 0.09, fill=self.t['accent'])
        return s

    def head(self, s, title, sub=None, label=None):
        self.text(s, 0.55, 0.36, 10, 0.3, label if label is not None else self.chapter, 13, font=F_SEMI,
                  color=self.t['accent'])
        self.text(s, 0.55, 0.66, 12.2, 0.6, title, 28, font=F_BOLD)
        if sub:
            self.text(s, 0.55, 1.36, 12.2, 0.4, sub, 15, color=self.t['sub'])

    def cover(self, title, sub, meta):
        s = super().new(footer=False)
        self.rect(s, 0, 0, 13.333, 7.5, fill='#0D1828')
        self.rect(s, 0, 0, 0.22, 7.5, fill='#14B8A6')
        s.shapes.add_picture(os.path.join(IMG, 'client-moavi.png'), Inches(1.0), Inches(1.2), Inches(0.9), Inches(0.9))
        self.text(s, 2.1, 1.38, 6, 0.6, [[('MOAVI ', F_BOLD, '#FFFFFF'), ('Desk', F_BOLD, '#2DD4BF')]], 30)
        self.text(s, 1.0, 2.9, 11, 0.9, title, 44, font=F_BOLD, color='#FFFFFF')
        self.text(s, 1.0, 3.95, 11, 0.5, sub, 18, color='#D5DEE9')
        self.rect(s, 1.0, 4.75, 0.9, 0.06, fill='#2DD4BF')
        self.text(s, 1.0, 5.05, 11, 1.2, meta, 13, color='#D5DEE9')
        return s

    def contents(self, items, title='이 문서의 순서'):
        s = self.new()
        self.head(s, title, label='CONTENTS')
        cols = 2
        per = (len(items) + 1) // 2
        for i, (num, name, desc) in enumerate(items):
            c, r = divmod(i, per)
            x = 0.55 + c * 6.3
            y = 1.95 + r * 0.82
            self.rect(s, x, y, 0.5, 0.5, fill=self.t['accent'], shape=MSO_SHAPE.OVAL)
            self.text(s, x, y + 0.02, 0.5, 0.46, str(num), 15, font=F_BOLD, color='#FFFFFF', align='c', anchor='m')
            self.text(s, x + 0.7, y - 0.02, 5.4, 0.35, name, 17, font=F_SEMI)
            self.text(s, x + 0.7, y + 0.32, 5.4, 0.35, desc, 12, color=self.t['sub'])
        return s

    def divider(self, num, title, sub):
        self.chapter = f'{num}  {title}'
        s = super().new(footer=False)
        self.rect(s, 0, 0, 13.333, 7.5, fill='#0F7B73')
        self.text(s, 1.0, 1.9, 3, 1.6, str(num), 110, font=F_BOLD, color='#FFFFFF')
        self.text(s, 1.0, 3.75, 11, 0.8, title, 40, font=F_BOLD, color='#FFFFFF')
        self.text(s, 1.0, 4.65, 11, 0.8, sub, 18, color='#E6FFFA')
        return s

    def steps(self, s, steps, x=0.55, y=1.95, w=4.6, size=13, gap=0.16):
        cpl = max(8, int(w / (size * 0.0128)))  # rough Korean chars per line
        for i, st in enumerate(steps, 1):
            lines = sum(max(1, -(-len(part) // cpl)) for part in st.split('\n'))
            h = lines * size * 0.0215 + 0.05
            self.rect(s, x, y + 0.02, 0.32, 0.32, fill=self.t['accent'], shape=MSO_SHAPE.OVAL)
            self.text(s, x, y + 0.03, 0.32, 0.3, str(i), 12, font=F_BOLD, color='#FFFFFF', align='c', anchor='m')
            self.text(s, x + 0.45, y, w - 0.45, h, st, size)
            y += max(h, 0.36) + gap
        return y

    def bullets(self, s, items, x=0.55, y=1.95, w=4.6, size=13, gap=0.14):
        cpl = max(8, int(w / (size * 0.0128)))
        for it in items:
            head, body = it if isinstance(it, tuple) else (None, it)
            self.rect(s, x, y + 0.11, 0.1, 0.1, fill=self.t['accent'])
            if head:
                self.text(s, x + 0.25, y, w - 0.25, 0.3, head, size + 1, font=F_SEMI)
                y += 0.34
            if body:
                lines = sum(max(1, -(-len(p) // cpl)) for p in body.split('\n'))
                h = lines * size * 0.0215 + 0.05
                self.text(s, x + 0.25, y, w - 0.25, h, body, size, color=self.t['text'] if not head else self.t['sub'])
                y += h
            y += gap
        return y

    def step_slide(self, title, sub, steps, img, tip=None, warn=None, caption=None, crop=None, img_box=None):
        s = self.new()
        self.head(s, title, sub)
        y = self.steps(s, steps)
        if tip:
            self.note(s, 0.55, max(y, 1.95) + 0.05, 4.6, 0.95, '팁', tip)
            y += 1.1
        if warn:
            self.note(s, 0.55, max(y, 1.95) + 0.05, 4.6, 0.95, '주의', warn, kind='warn')
        bx = img_box or (5.45, 1.95, 7.35, 4.6)
        px, py, pw, ph = self.image(s, img, *bx, crop=crop)
        if caption:
            self.caption(s, bx[0], py + ph + 0.08, bx[2], caption)
        return s

    def two_images(self, title, sub, a, b, cap_a, cap_b, crop_a=None, crop_b=None):
        s = self.new()
        self.head(s, title, sub)
        for i, (im, cap, cr) in enumerate(((a, cap_a, crop_a), (b, cap_b, crop_b))):
            x = 0.55 + i * 6.2
            px, py, pw, ph = self.image(s, im, x, 1.95, 6.0, 4.4, crop=cr)
            self.caption(s, x, py + ph + 0.1, 6.0, cap)
        return s
