"""Builds assets/projects/<slug>-{light,dark}.svg: one animated card per project.

Each card traces its own border, pulses a status dot and shows the stack as chips.
Edit PROJECTS, then run python3 tools/build_projects.py.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from typeset import Doc, load_faces

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "projects")
os.makedirs(OUT, exist_ok=True)

PROJECTS = [
    ("snip", "Snip", "repo", "URL shortener on Amazon EKS, shipped through a CI/CD pipeline with scanning, tests and autoscaling.", ["Node.js", "PostgreSQL", "Redis", "EKS"]),
    ("web-server", "Web server using Docker", "repo", "Small hardened nginx image that serves my portfolio, scanned in CI and published to GHCR.", ["Docker", "nginx", "GitHub Actions"]),
    ("hire-alpha", "Hire Alpha", "live", "AI job portal for posting roles and applying in a few clicks.", ["React", "Supabase", "Clerk"]),
    ("finstyra", "Finstyra", "live", "Free financial calculators plus loan, insurance and investment comparisons.", ["Next.js", "TypeScript"]),
    ("bowlistry", "Bowlistry 2.0", "repo", "Food delivery app with menus, cart and Razorpay checkout.", ["React", "Express", "MongoDB"]),
    ("fleet-fetch", "Fleet Fetch", "live", "Quick-commerce storefront for fast local delivery.", ["Web", "E-commerce"]),
]
W, H = 580, 210
THEMES = {
    "light": dict(bg="#FFFFFF", border="#EAEAEA", grid="#F5F5F5", ink="#000000", soft="#555555", dim="#8F8F8F", chip="#F2F2F2"),
    "dark": dict(bg="#000000", border="#2E2E2E", grid="#101010", ink="#EDEDED", soft="#A1A1A1", dim="#6B6B6B", chip="#161616"),
}


def wrap(face, text, size, width):
    lines, cur = [], ""
    for word in text.split():
        trial = (cur + " " + word).strip()
        if face.width(trial, size) <= width:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    return lines + [cur]


def build(i, slug, name, status, desc, stack, theme):
    c = THEMES[theme]
    F = load_faces()
    doc = Doc("c")
    per = 2 * (W - 2) + 2 * (H - 2)
    delay = i * 0.9
    css = (
        f".trace{{stroke-dasharray:140 {per - 140};animation:trace 7s {delay}s linear infinite}}"
        f"@keyframes trace{{from{{stroke-dashoffset:0}}to{{stroke-dashoffset:-{per}}}}}"
        ".pulse{transform-box:fill-box;transform-origin:center;animation:pulse 2s ease-out infinite}"
        "@keyframes pulse{0%{transform:scale(1);opacity:.6}100%{transform:scale(3);opacity:0}}"
        f".arrow{{animation:nudge 2.4s {delay}s ease-in-out infinite}}@keyframes nudge{{0%,70%,100%{{transform:translate(0,0)}}85%{{transform:translate(3px,-3px)}}}}"
        "@media (prefers-reduced-motion:reduce){.trace,.pulse,.arrow{animation:none}.trace{opacity:0}}"
    )
    g = "".join(f"M0 {y}.5H{W}" for y in range(30, H, 30)) + "".join(f"M{x}.5 0V{H}" for x in range(30, W, 30))
    body = [
        f'<rect x=".5" y=".5" width="{W - 1}" height="{H - 1}" rx="12" fill="{c["bg"]}" stroke="{c["border"]}"/>',
        f'<path d="{g}" stroke="{c["grid"]}"/>',
        f'<rect class="trace" x="1" y="1" width="{W - 2}" height="{H - 2}" rx="11.5" fill="none" stroke="{c["ink"]}" stroke-width="1.5" stroke-linecap="round"/>',
        doc.text(F["semi"], name, 24, 28, 52, fill=c["ink"]),
    ]
    label = "live site" if status == "live" else "source on GitHub"
    lw = F["kalam"].width(label, 12)
    body.append(doc.text(F["kalam"], label, 12, W - 58, 47, anchor="end", fill=c["dim"]))
    dx = W - 58 - lw - 12
    body.append(f'<circle class="pulse" cx="{dx:.1f}" cy="43" r="3.5" fill="{c["ink"]}"/><circle cx="{dx:.1f}" cy="43" r="3.5" fill="{c["ink"]}"/>')
    body.append(f'<g class="arrow"><path d="M{W - 40} 50l10 -10M{W - 40} 40h10v10" fill="none" stroke="{c["ink"]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></g>')
    for k, line in enumerate(wrap(F["reg"], desc, 16, W - 56)[:3]):
        body.append(doc.text(F["reg"], line, 16, 28, 90 + k * 24, fill=c["soft"]))
    x = 28
    for t in stack:
        tw = F["kalam"].width(t, 12) + 20
        body.append(f'<rect x="{x}" y="{H - 48}" width="{tw:.1f}" height="24" rx="12" fill="{c["chip"]}" stroke="{c["border"]}"/>')
        body.append(doc.text(F["kalam"], t, 12, x + 10, H - 32, fill=c["soft"]))
        x += tw + 8
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-labelledby="t d">'
           f'<title id="t">{name}</title><desc id="d">{desc} Built with {", ".join(stack)}.</desc><style>{css}</style>'
           f'<defs>{doc.defs_svg()}</defs>{"".join(body)}</svg>')
    open(os.path.join(OUT, f"{slug}-{theme}.svg"), "w").write(svg)


if __name__ == "__main__":
    for i, p in enumerate(PROJECTS):
        for t in THEMES:
            build(i, *p, t)
    print(f"{len(PROJECTS) * 2} cards in {os.path.normpath(OUT)}")
