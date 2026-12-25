"""Rebuilds .github/scripts/glyphs.json: Archivo outlines the stats cards draw text with."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from typeset import load_faces

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".github", "scripts", "glyphs.json")

faces = load_faces()
data = {"upm": 1000, "faces": {}}
for key in ("reg", "semi"):
    f = faces[key]
    cmap = f.tt.getBestCmap()
    glyphs = {}
    for cp in range(32, 127):
        if cp not in cmap:
            continue
        name = cmap[cp]
        glyphs[chr(cp)] = [f.tt["hmtx"][name][0], f.glyph_path(f.order.index(name))]
    tnum = {}
    for ch in "0123456789":
        gid, adv, _, _ = f.shape(ch, {"tnum": True})[0]
        tnum[ch] = [adv, f.glyph_path(gid)]
    data["faces"][key] = {
        "ascender": f.ascender, "descender": f.descender, "capHeight": f.cap_height,
        "glyphs": glyphs, "tnum": tnum,
    }
with open(OUT, "w") as fh:
    json.dump(data, fh, separators=(",", ":"))
print(os.path.normpath(OUT))
