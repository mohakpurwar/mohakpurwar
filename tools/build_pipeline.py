"""Builds assets/pipeline-{light,dark}.svg: a CI/CD run that loops forever.

A build packet travels commit -> build -> test -> scan -> deploy -> monitor;
each stage ticks green... in black and white, then the run starts again.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from typeset import Doc, load_faces
from geom import pct

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
STAGES = [("commit", "git push"), ("build", "docker build"), ("test", "unit + api"),
          ("scan", "trivy"), ("deploy", "helm upgrade"), ("monitor", "prometheus")]
W, H = 1200, 220
CYCLE = 9.0
THEMES = {
    "light": dict(bg="#FFFFFF", border="#EAEAEA", grid="#F4F4F4", ink="#000000", soft="#666666", dim="#A1A1A1", node="#FFFFFF", track="#E5E5E5"),
    "dark": dict(bg="#000000", border="#2E2E2E", grid="#111111", ink="#EDEDED", soft="#A1A1A1", dim="#5C5C5C", node="#0A0A0A", track="#262626"),
}


def build(theme):
    c = THEMES[theme]
    F = load_faces()
    doc = Doc("p")
    n = len(STAGES)
    x0, x1, cy = 110, W - 110, 112
    xs = [x0 + i * (x1 - x0) / (n - 1) for i in range(n)]
    travel = 6.4  # seconds the packet takes end to end
    t_at = [0.4 + travel * i / (n - 1) for i in range(n)]
    k = lambda s: s / CYCLE
    css = [
        f".pkt{{animation:pkt {CYCLE}s linear infinite}}",
        f"@keyframes pkt{{0%,{pct(k(t_at[0]))}{{transform:translateX(0);opacity:1}}"
        f"{pct(k(t_at[-1]))}{{transform:translateX({x1 - x0}px);opacity:1}}{pct(k(t_at[-1] + .6))},100%{{transform:translateX({x1 - x0}px);opacity:0}}}}",
        f".fill{{transform-box:fill-box;transform-origin:0 50%;animation:fill {CYCLE}s linear infinite}}",
        f"@keyframes fill{{0%,{pct(k(t_at[0]))}{{transform:scaleX(0)}}{pct(k(t_at[-1]))},{pct(k(CYCLE - .5))}{{transform:scaleX(1)}}100%{{transform:scaleX(0)}}}}",
        f".status{{animation:status {CYCLE}s infinite}}",
        f"@keyframes status{{0%,{pct(k(t_at[-1]))}{{opacity:0}}{pct(k(t_at[-1] + .2))},{pct(k(CYCLE - .5))}{{opacity:1}}100%{{opacity:0}}}}",
        ".run{animation:run %ss infinite}" % CYCLE,
        f"@keyframes run{{0%,{pct(k(t_at[-1]))}{{opacity:1}}{pct(k(t_at[-1] + .2))},100%{{opacity:0}}}}",
        "@media (prefers-reduced-motion:reduce){.pkt,.fill,.status,.run,.dot,.ring{animation:none!important}.pkt,.run{opacity:0}.fill{transform:none}.status,.dot{opacity:1}}",
    ]
    body = [f'<rect x=".5" y=".5" width="{W - 1}" height="{H - 1}" rx="12" fill="{c["bg"]}" stroke="{c["border"]}"/>']
    g = "".join(f"M0 {y}.5H{W}" for y in range(44, H, 44)) + "".join(f"M{x}.5 0V{H}" for x in range(44, W, 44))
    body.append(f'<path d="{g}" stroke="{c["grid"]}"/>')
    body.append(doc.text(F["semi"], "Pipeline", 18, 40, 44, fill=c["ink"]))
    body.append(doc.text(F["kalam"], "main  /  every push", 13, 128, 44, fill=c["dim"]))
    body.append(f'<g class="run">{doc.text(F["kalam"], "running", 13, W - 40, 44, anchor="end", fill=c["soft"])}</g>')
    body.append(f'<g class="status">{doc.text(F["kalam"], "deployed", 13, W - 40, 44, anchor="end", fill=c["ink"])}</g>')
    body.append(f'<path d="M{x0} {cy}H{x1}" stroke="{c["track"]}" stroke-width="2"/>')
    body.append(f'<rect class="fill" x="{x0}" y="{cy - 1}" width="{x1 - x0}" height="2" fill="{c["ink"]}"/>')
    for i, ((name, cmd), x) in enumerate(zip(STAGES, xs)):
        tk = k(t_at[i])
        css.append(f".d{i}{{opacity:.0;animation:d{i} {CYCLE}s infinite}}")
        css.append(f"@keyframes d{i}{{0%,{pct(tk - .002)}{{opacity:0}}{pct(tk)},{pct(k(CYCLE - .5))}{{opacity:1}}100%{{opacity:0}}}}")
        css.append(f".r{i}{{transform-box:fill-box;transform-origin:center;opacity:0;animation:r{i} {CYCLE}s infinite}}")
        css.append(f"@keyframes r{i}{{0%,{pct(tk)}{{transform:scale(1);opacity:0}}{pct(tk + .005)}{{opacity:.5}}{pct(tk + .1)},100%{{transform:scale(2.6);opacity:0}}}}")
        body.append(f'<circle cx="{x:.1f}" cy="{cy}" r="15" fill="{c["node"]}" stroke="{c["track"]}" stroke-width="2"/>')
        body.append(f'<circle class="ring r{i}" cx="{x:.1f}" cy="{cy}" r="15" fill="none" stroke="{c["ink"]}" stroke-width="2"/>')
        body.append(f'<g class="dot d{i}"><circle cx="{x:.1f}" cy="{cy}" r="15" fill="{c["ink"]}"/>'
                    f'<path d="M{x - 6:.1f} {cy}l4 4l8 -8" fill="none" stroke="{c["bg"]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>')
        body.append(doc.text(F["med"], name, 16, x, cy + 46, anchor="middle", fill=c["ink"]))
        body.append(doc.text(F["kalam"], cmd, 12, x, cy + 68, anchor="middle", fill=c["dim"]))
    body.append(f'<g class="pkt"><circle cx="{x0}" cy="{cy}" r="6" fill="{c["ink"]}"/><circle cx="{x0}" cy="{cy}" r="12" fill="{c["ink"]}" opacity=".15"/></g>')
    desc = "A CI/CD pipeline running in a loop: " + ", ".join(f"{a} ({b})" for a, b in STAGES) + "."
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-labelledby="t d">'
           f'<title id="t">Deploy pipeline</title><desc id="d">{desc}</desc><style>{"".join(css)}</style>'
           f'<defs>{doc.defs_svg()}</defs>{"".join(body)}</svg>')
    path = os.path.join(OUT, f"pipeline-{theme}.svg")
    open(path, "w").write(svg)
    return path


if __name__ == "__main__":
    for t in THEMES:
        print(build(t))
