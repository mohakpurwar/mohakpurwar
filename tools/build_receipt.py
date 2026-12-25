"""Builds assets/receipt.svg: an adding-machine receipt that prints the About section.

The paper feeds up out of a printer slot one line at a time, holds, then gets torn
off and the loop starts again. Respects prefers-reduced-motion (shows the finished
receipt). The barcode is a real Code 128 encoding of github.com/mohakpurwar.
"""
import os
import sys

import barcode
from xml.sax.saxutils import escape

sys.path.insert(0, os.path.dirname(__file__))
from typeset import Doc, Face, FONT_DIR
from geom import pct

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
os.makedirs(OUT, exist_ok=True)

MM = f"{FONT_DIR}/geist-mono/package/files/geist-mono-latin-%d-normal.woff2"
REG = Face("mm400", MM % 400)
BOLD = Face("mm700", MM % 700)
LIGHT = Face("mm300", MM % 300)

CW = 460                      # canvas width
PW = 392                      # paper width
PX = (CW - PW) / 2            # paper x
PAD = 26
INK = "#000000"
FADED = "#666666"
PAPER = "#FFFFFF"
EDGE = "#EAEAEA"

CYCLE = 20.0
PRINT_START = 0.7
TEAR = 17.6
TEAR_DUR = 0.7
RESET = 18.6
FADE_IN = 19.4
MOVE = 0.13

# ---- what the receipt says: edit these, then run python3 tools/build_receipt.py ----
# Each line holds about 33 characters (label + value); an empty label continues the line above.
HEADER = ["MOHAK PURWAR", "SDE, DevOps & cloud", "Mumbai, India"]
TOTAL = ("TOTAL", "build, deploy, scale")
THANKS = "Thanks for visiting!"
BARCODE = "github.com/mohakpurwar"   # encoded as a real, scannable Code 128 barcode
ITEMS = [
    ("Now", "SDE, Bank of America"),
    ("Before", "SDE intern, UIDAI"),
    ("Cloud", "AWS, GCP, EKS"),
    ("Ships with", "Docker, K8s, Helm"),
    ("Infra as code", "Terraform, Ansible"),
    ("Watches", "Prometheus, Grafana"),
    ("Backend", "Java, Python, Node"),
    ("Side projects", "Finstyra"),
    ("", "Hire Alpha"),
    ("Tabs or spaces", "tabs"),
]
# ----------------------------------------------------------------------------------


def leader_line(doc, face, size, label, value, y, fill, width_chars):
    """label ....... value on the monospace grid."""
    adv = face.tt["hmtx"]["a"][0] * size / face.upm
    n = width_chars
    dots = n - len(label) - len(value) - 2
    if not label:
        return doc.text(face, value, size, PX + PW - PAD, y, anchor="end", fill=fill)
    x = PX + PAD
    lbl = doc.text(face, label, size, x, y, fill=fill)
    lead = doc.text(face, "." * max(dots, 2), size, x + (len(label) + 1) * adv, y, fill=FADED)
    val = doc.text(face, value, size, PX + PW - PAD, y, anchor="end", fill=fill)
    return lbl + lead + val


def zigzag(x0, x1, y, h, step, up):
    pts = []
    n = max(2, round(abs(x1 - x0) / step))
    step = (x1 - x0) / n
    for i in range(n + 1):
        px = x0 + i * step
        py = y + (0 if i % 2 == 0 else (-h if up else h))
        pts.append(f"{px:.1f} {py:.1f}")
    return pts


def build():
    doc = Doc(prefix="r")
    size = 14
    adv = REG.tt["hmtx"]["a"][0] * size / REG.upm
    chars = int((PW - 2 * PAD) / adv)

    # ---- lay out the receipt top to bottom (paper space, y=0 is the top edge) ----
    elems = []  # (svg, bottom_y, kind)
    y = 44
    def add(svg, bottom, kind="line"):
        elems.append((svg, bottom, kind))

    cx = PX + PW / 2
    add(doc.text(BOLD, HEADER[0], 22, cx, y, anchor="middle", fill=INK), y + 6)
    y += 26
    for sub in HEADER[1:]:
        add(doc.text(REG, sub, 13, cx, y, anchor="middle", fill=FADED), y + 5)
        y += 20
    y += 2
    def dashes(y):
        return f'<path d="M{PX + PAD} {y}H{PX + PW - PAD}" stroke="{INK}" stroke-width="1.4" stroke-dasharray="5 4" opacity=".7"/>'
    add(dashes(y), y + 2, "rule")
    y += 30
    for label, value in ITEMS:
        add(leader_line(doc, REG, size, label, value, y, INK, chars), y + 5)
        y += 25
    y -= 3
    add(dashes(y), y + 2, "rule")
    y += 32
    bsize = 16
    badv = BOLD.tt["hmtx"]["a"][0] * bsize / BOLD.upm
    bchars = int((PW - 2 * PAD) / badv)
    add(leader_line(doc, BOLD, bsize, TOTAL[0], TOTAL[1], y, INK, bchars), y + 6)
    y += 16
    add(dashes(y) + dashes(y + 5), y + 7, "rule")
    y += 34
    add(doc.text(REG, THANKS, 14, cx, y, anchor="middle", fill=INK), y + 5)
    y += 18

    # real Code 128 barcode
    code = barcode.get("code128", BARCODE)
    modules = code.build()[0]
    mw = 1.12
    bw = len(modules) * mw
    bx = cx - bw / 2
    bars = []
    i = 0
    while i < len(modules):
        if modules[i] == "1":
            j = i
            while j < len(modules) and modules[j] == "1":
                j += 1
            bars.append(f"M{bx + i * mw:.2f} {y}h{(j - i) * mw:.2f}v42h-{(j - i) * mw:.2f}z")
            i = j
        else:
            i += 1
    add(f'<path d="{"".join(bars)}" fill="{INK}"/>', y + 42, "barcode")
    y += 60
    add(doc.text(REG, BARCODE, 12, cx, y, anchor="middle", fill=FADED), y + 5)
    paper_h = y + 30

    # ---- geometry of paper + printer ----
    top = zigzag(PX, PX + PW, 6, 6, 9, up=True)
    bottom = zigzag(PX + PW, PX, paper_h - 6, 6, 9, up=False)
    paper_d = "M" + " L".join(top + [f"{PX + PW} {paper_h - 6}"] + bottom + [f"{PX} 6"]) + "Z"

    slot_y = paper_h + 22
    H = slot_y + 66
    ty_end = slot_y - paper_h
    ty_start = slot_y - 18

    # ---- timeline ----
    events = []  # (time, ty, element index)
    t = PRINT_START
    for idx, (_svg, bottom_y, kind) in enumerate(elems):
        ty = slot_y - 4 - bottom_y
        events.append((t, ty, idx))
        t += {"rule": 0.22, "barcode": 0.5}.get(kind, 0.34)
    t_last = t
    t_feed_end = t_last + 0.55

    def k(sec):
        return sec / CYCLE

    # paper keyframes
    # hold each position until just before the next event
    keyed = []
    for n, (te, ty, _i) in enumerate(events):
        nxt = events[n + 1][0] if n + 1 < len(events) else t_last
        keyed.append((k(te), ty))
        keyed.append((k(nxt - MOVE), ty))
    kf = [f"0%{{transform:translateY({ty_start:.1f}px);opacity:1}}",
          f"{pct(k(PRINT_START - MOVE))}{{transform:translateY({ty_start:.1f}px);animation-timing-function:ease-out}}"]
    for (kt, ty) in keyed:
        kf.append(f"{pct(kt)}{{transform:translateY({ty:.1f}px);animation-timing-function:ease-out}}")
    kf.append(f"{pct(k(t_feed_end))}{{transform:translateY({ty_end:.1f}px);opacity:1}}")
    kf.append(f"{pct(k(TEAR))}{{transform:translateY({ty_end:.1f}px);opacity:1;animation-timing-function:ease-in}}")
    kf.append(f"{pct(k(TEAR + TEAR_DUR))}{{transform:translateY({ty_end - 70:.1f}px);opacity:0}}")
    kf.append(f"{pct(k(RESET))}{{transform:translateY({ty_end - 70:.1f}px);opacity:0}}")
    kf.append(f"{pct(k(RESET) + 0.0005)}{{transform:translateY({ty_start:.1f}px);opacity:0}}")
    kf.append(f"{pct(k(FADE_IN))}{{transform:translateY({ty_start:.1f}px);opacity:0}}")
    kf.append(f"100%{{transform:translateY({ty_start:.1f}px);opacity:1}}")

    css = [
        f".paper{{transform:translateY({ty_start:.1f}px);animation:feed {CYCLE}s infinite}}",
        "@keyframes feed{" + "".join(kf) + "}",
        f".led-print{{opacity:0;animation:ledw {CYCLE}s infinite}}",
        f"@keyframes ledw{{0%,{pct(k(PRINT_START - 0.05))}{{opacity:0}}{pct(k(PRINT_START))},{pct(k(t_feed_end))}{{opacity:1}}{pct(k(t_feed_end) + 0.001)},100%{{opacity:0}}}}",
        ".blink{animation:blink .26s steps(2,jump-none) infinite}",
        "@keyframes blink{0%{opacity:1}100%{opacity:.15}}",
    ]
    body = []
    for (te, ty, idx) in events:
        svg, _b, _kind = elems[idx]
        css.append(f".e{idx}{{opacity:0;animation:e{idx} {CYCLE}s infinite}}")
        css.append(
            f"@keyframes e{idx}{{0%,{pct(k(te) - 0.0006)}{{opacity:0}}{pct(k(te))},{pct(k(RESET))}{{opacity:1}}{pct(k(RESET) + 0.0005)},100%{{opacity:0}}}}"
        )
        body.append(f'<g class="e{idx}">{svg}</g>')
    css.append(
        "@media (prefers-reduced-motion:reduce){"
        + f".paper{{animation:none;transform:translateY({ty_end:.1f}px)}}"
        + "".join(f".e{i}" + ("," if i < len(elems) - 1 else "") for i in range(len(elems)))
        + "{animation:none;opacity:1}.led-print,.blink{animation:none;opacity:0}}"
    )

    # ---- printer ----
    dev_x, dev_w = 14, CW - 28
    printer = (
        f'<rect x="{dev_x}" y="{slot_y - 10}" width="{dev_w}" height="60" rx="14" fill="#1A1A1A"/>'
        f'<rect x="{dev_x}" y="{slot_y - 10}" width="{dev_w}" height="20" rx="10" fill="#262626"/>'
        f'<rect x="{PX - 10}" y="{slot_y - 3}" width="{PW + 20}" height="7" rx="3.5" fill="#000000"/>'
        f'<rect x="{dev_x + 26}" y="{slot_y + 26}" width="84" height="8" rx="4" fill="#111111"/>'
        f'<circle cx="{dev_x + dev_w - 34}" cy="{slot_y + 30}" r="4.5" fill="#3A3A3A"/>'
        f'<g class="led-print"><circle class="blink" cx="{dev_x + dev_w - 34}" cy="{slot_y + 30}" r="4.5" fill="#EDEDED"/></g>'
    )

    shadow = f'<path d="{paper_d}" transform="translate(3 4)" fill="#14141A" opacity=".10"/>'
    paper = f'<path d="{paper_d}" fill="{PAPER}" stroke="{EDGE}" stroke-width="1"/>'

    title = f"About {HEADER[0].title()}, printed as a receipt"
    lines, prev = [], None
    for label, value in ITEMS:
        if label:
            lines.append(f"{label}: {value}")
        else:
            lines[-1] += f", {value}"
    desc = (", ".join(HEADER) + ". " + ". ".join(lines) + f". {TOTAL[0].title()}: {TOTAL[1]}. {THANKS}")
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{CW}" height="{H}" viewBox="0 0 {CW} {H}" role="img" aria-labelledby="t d">'
        f'<title id="t">{escape(title)}</title><desc id="d">{escape(desc)}</desc>'
        f'<style>{"".join(css)}</style>'
        f'<defs><clipPath id="slot"><rect x="0" y="0" width="{CW}" height="{slot_y}"/></clipPath>{doc.defs_svg()}</defs>'
        f'<g clip-path="url(#slot)"><g class="paper">{shadow}{paper}{"".join(body)}</g></g>'
        f'{printer}'
        "</svg>"
    )
    path = os.path.join(OUT, "receipt.svg")
    open(path, "w").write(svg)
    return path, len(svg), H, round(t_feed_end, 2)


if __name__ == "__main__":
    print(build())
