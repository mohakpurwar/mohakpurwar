"""Builds assets/header-light.svg and assets/header-dark.svg.

Ledger paper with a compound-growth curve that plots itself, 2022 -> now.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from typeset import Doc, load_faces
from geom import catmull_rom, segments_length, bez, cubic_bezier_ease, invert_ease, pct

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")

# ---- words on the header: edit these, then run python3 tools/build_header.py ----
NAME = "Mohak Purwar"
LINE_1 = "SDE at Bank of America: DevOps, cloud, backend."
LINE_2 = "I build backend systems, then deploy and scale them."
YEARS = [2022, 2023, 2024, 2025, 2026, 2027]
# ----------------------------------------------------------------------------
os.makedirs(OUT, exist_ok=True)

W, H = 1200, 360
CYCLE = 12.0          # seconds per loop
DRAW_START = 0.25     # s
DRAW_END = 3.4        # s
FADE_START = 10.9     # s
FADE_END = 11.6       # s
EASE = (0.45, 0.0, 0.25, 1.0)

THEMES = {
    "light": dict(
        paper="#FFFFFF", rule="#F2F2F2", margin="#F2F2F2", column="#F2F2F2",
        name="#000000", desc="#666666", year="#8F8F8F", axis="#D4D4D4",
        curve="#000000", area="#000000", area_op=0.05, pencil="#8F8F8F",
        hole="#FFFFFF", ring="#FFFFFF", border="#EAEAEA",
    ),
    "dark": dict(
        paper="#000000", rule="#141414", margin="#141414", column="#141414",
        name="#EDEDED", desc="#A1A1A1", year="#7C7C7C", axis="#333333",
        curve="#EDEDED", area="#EDEDED", area_op=0.06, pencil="#7C7C7C",
        hole="#000000", ring="#000000", border="#2E2E2E",
    ),
}


def build(theme):
    c = THEMES[theme]
    F = load_faces()
    doc = Doc(prefix="h")
    out = []

    # ---------- paper ----------
    holes = []
    hole_r = 9
    mask = (
        '<mask id="paper-mask"><rect width="100%" height="100%" rx="18" fill="#fff"/>'
        + "".join(f'<circle cx="{x}" cy="{y}" r="{hole_r}" fill="#000"/>' for x, y in holes)
        + "</mask>"
    )
    paper = [f'<rect x=".5" y=".5" width="{W-1}" height="{H-1}" rx="12" fill="{c["paper"]}" stroke="{c["border"]}"/>']
    # horizontal ledger rules
    for y in range(60, H - 10, 30):
        paper.append(f'<path d="M0 {y}.5H{W}" stroke="{c["rule"]}" stroke-width="1"/>')
    # amount columns on the right side
    for x in (870, 990, 1110):
        paper.append(f'<path d="M{x}.5 0V{H}" stroke="{c["column"]}" stroke-width="1"/>')
    # red double margin
    for x in (86, 91):
        paper.append(f'<path d="M{x}.5 0V{H}" stroke="{c["margin"]}" stroke-width="1.2"/>')
    # hole shading ring (gives the punched holes a soft edge)
    for x, y in holes:
        paper.append(f'<circle cx="{x}" cy="{y}" r="{hole_r + 1.5}" fill="none" stroke="{c["hole"]}" stroke-width="3"/>')

    # ---------- type ----------
    tx = 116
    out.append(doc.text(F["nameX"], NAME, 84, tx, 150, fill=c["name"]))
    out.append(doc.text(F["reg"], LINE_1, 27, tx, 210, fill=c["desc"]))
    out.append(doc.text(F["reg"], LINE_2, 27, tx, 240, fill=c["desc"]))

    # ---------- plot ----------
    years = YEARS
    x0, x1 = 690, 1150
    axis_y = 300
    xs = [x0 + (x1 - x0) * i / (len(years) - 1) for i in range(len(years))]
    vals = [1.55 ** i for i in range(len(years))]
    y_lo, y_hi = 286, 64
    ys = [y_lo - (v - vals[0]) / (vals[-1] - vals[0]) * (y_lo - y_hi) for v in vals]
    pts = list(zip(xs, ys))
    d, segs = catmull_rom(pts)
    length, ends = segments_length(segs)
    L = math.ceil(length) + 2

    # axis + year ticks (static)
    axis = [f'<path d="M{x0 - 24} {axis_y}.5H{x1 + 28}" stroke="{c["axis"]}" stroke-width="1.5"/>']
    for x, yr in zip(xs, years):
        axis.append(f'<path d="M{x:.1f} {axis_y - 5}V{axis_y + 5}" stroke="{c["axis"]}" stroke-width="1.5"/>')
        axis.append(doc.text(F["med"], str(yr), 16, x, axis_y + 28, anchor="middle", fill=c["year"]))

    # timing
    ease = cubic_bezier_ease(*EASE)
    k_ds, k_de = DRAW_START / CYCLE, DRAW_END / CYCLE
    k_fs, k_fe = FADE_START / CYCLE, FADE_END / CYCLE
    # when the pen reaches each point (by arc length fraction)
    fracs = [0.0] + [e / length for e in ends]
    t_pts = [k_ds + invert_ease(ease, f) * (k_de - k_ds) for f in fracs]

    css = [
        f".curve{{stroke-dasharray:{L};stroke-dashoffset:{L};animation:draw {CYCLE}s infinite}}",
        f"@keyframes draw{{0%,{pct(k_ds)}{{stroke-dashoffset:{L};animation-timing-function:cubic-bezier({','.join(map(str, EASE))})}}{pct(k_de)},100%{{stroke-dashoffset:0}}}}",
        f".area{{opacity:0;animation:area {CYCLE}s infinite}}",
        f"@keyframes area{{0%,{pct(k_de - 0.04)}{{opacity:0}}{pct(k_de + 0.06)},{pct(k_fs)}{{opacity:1}}{pct(k_fe)},100%{{opacity:0}}}}",
        f".plot{{animation:fade {CYCLE}s infinite}}",
        f"@keyframes fade{{0%,{pct(k_fs)}{{opacity:1}}{pct(k_fe)},100%{{opacity:0}}}}",
        ".pt{transform-box:fill-box;transform-origin:center;transform:scale(0)}",
        f".tip,.halo{{opacity:0;animation:tip {CYCLE}s infinite}}",
        f"@keyframes tip{{0%,{pct(k_ds - 0.005)}{{opacity:0}}{pct(k_ds)},100%{{opacity:1}}}}",
        ".halo circle{transform-box:fill-box;transform-origin:center;animation:pulse 2.2s ease-out infinite}",
        "@keyframes pulse{0%{transform:scale(1);opacity:.45}100%{transform:scale(3.4);opacity:0}}",
        ".note{opacity:0;animation:note %ss infinite}" % CYCLE,
        f"@keyframes note{{0%,{pct(k_de - 0.02)}{{opacity:0}}{pct(k_de + 0.05)},{pct(k_fs)}{{opacity:1}}{pct(k_fe)},100%{{opacity:0}}}}",
        ".static-tip{display:none}",
    ]
    pt_svg = []
    for i, ((px, py), tp) in enumerate(zip(pts[:-1], t_pts[:-1])):
        css.append(f".p{i}{{animation:p{i} {CYCLE}s infinite}}")
        css.append(
            f"@keyframes p{i}{{0%,{pct(tp)}{{transform:scale(0)}}{pct(tp + 0.02)}{{transform:scale(1.25)}}{pct(tp + 0.035)},100%{{transform:scale(1)}}}}"
        )
        pt_svg.append(
            f'<circle class="pt p{i}" cx="{px:.1f}" cy="{py:.1f}" r="5.5" fill="{c["curve"]}" stroke="{c["ring"]}" stroke-width="2.5"/>'
        )
    # reduced motion: show the finished chart, no movement
    css.append(
        "@media (prefers-reduced-motion:reduce){.curve,.area,.plot,.pt,.tip,.halo,.halo circle,.note{animation:none!important}"
        ".curve{stroke-dashoffset:0}.area,.note{opacity:1}.pt{transform:scale(1)}.tip{display:none}.halo{opacity:0}.static-tip{display:inline}}"
    )

    area_d = d + f" L{x1:.1f} {axis_y} L{x0:.1f} {axis_y} Z"
    ex, ey = pts[-1]
    km = f"0;0;1;1"
    kt = f"0;{k_ds:.5f};{k_de:.5f};1"
    ks = f"0 0 1 1;{' '.join(map(str, EASE))};0 0 1 1"

    plot = [
        f'<path class="area" d="{area_d}" fill="{c["area"]}" fill-opacity="{c["area_op"]}"/>',
        f'<path id="curve" class="curve" d="{d}" fill="none" stroke="{c["curve"]}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
        *pt_svg,
        # pen tip that rides the curve, then rests on "now"
        f'<g class="halo"><circle cx="0" cy="0" r="7" fill="{c["curve"]}"/>'
        f'<animateMotion dur="{CYCLE}s" repeatCount="indefinite" calcMode="spline" keyPoints="{km}" keyTimes="{kt}" keySplines="{ks}"><mpath href="#curve"/></animateMotion></g>',
        f'<g class="tip"><circle cx="0" cy="0" r="7.5" fill="{c["curve"]}" stroke="{c["ring"]}" stroke-width="3"/>'
        f'<animateMotion dur="{CYCLE}s" repeatCount="indefinite" calcMode="spline" keyPoints="{km}" keyTimes="{kt}" keySplines="{ks}"><mpath href="#curve"/></animateMotion></g>',
        f'<circle class="static-tip" cx="{ex:.1f}" cy="{ey:.1f}" r="7.5" fill="{c["curve"]}" stroke="{c["ring"]}" stroke-width="3"/>',
    ]

    # pencil note: the compound interest formula, written beside the curve
    note_x, note_y = 858, 112
    note = doc.text(F["kalam"], "A = P(1 + r)", 24, note_x, note_y, fill=c["pencil"])
    nw = F["kalam"].width("A = P(1 + r)", 24)
    sup = doc.text(F["kalam"], "n", 16, note_x + nw + 2, note_y - 11, fill=c["pencil"])
    # a quick pencil arrow from the note toward the curve
    ax0, ay0 = note_x + 112, note_y + 16
    ax1, ay1 = note_x + 168, note_y + 48
    arrow = (
        f'<path d="M{ax0} {ay0} C{ax0 + 8} {ay0 + 22} {ax1 - 26} {ay1 - 2} {ax1} {ay1}" '
        f'fill="none" stroke="{c["pencil"]}" stroke-width="2" stroke-linecap="round"/>'
        f'<path d="M{ax1 - 12} {ay1 - 9} L{ax1} {ay1} L{ax1 - 13} {ay1 + 5}" '
        f'fill="none" stroke="{c["pencil"]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
    )
    note_g = f'<g class="note" transform="translate(0 0)">{note}{sup}{arrow}</g>'

    title = NAME
    desc = (f"{LINE_1} {LINE_2} A compound-growth curve plots itself across ledger paper "
            f"from {YEARS[0]} to {YEARS[-1]}.")
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-labelledby="t d">'
        f'<title id="t">{title}</title><desc id="d">{desc}</desc>'
        f'<style>{"".join(css)}</style>'
        f'<defs>{mask}{doc.defs_svg()}</defs>'
        f'<g mask="url(#paper-mask)">{"".join(paper)}</g>'
        f'{"".join(axis)}'
        f'<g class="plot">{"".join(plot)}</g>'
        f'{note_g}'
        f'{"".join(out)}'
        "</svg>"
    )
    path = os.path.join(OUT, f"header-{theme}.svg")
    open(path, "w").write(svg)
    return path, len(svg)


if __name__ == "__main__":
    for t in THEMES:
        print(build(t))
