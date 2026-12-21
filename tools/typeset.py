"""Tiny typesetter: shapes text with HarfBuzz and emits SVG glyph outlines.

Text is drawn as <path> outlines (defined once in <defs>, placed with <use>),
so it renders identically in every browser, with no web fonts. That matters
because GitHub serves README images in a sandbox that blocks font loading.
"""
import io
import os
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.join(HERE, ".fonts")
CACHE = os.path.join(FONT_DIR, "instances")


def _r(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


class Face:
    def __init__(self, key, path, axes=None):
        self.key = key
        os.makedirs(CACHE, exist_ok=True)
        cache_path = os.path.join(CACHE, f"{key}.ttf")
        if not os.path.exists(cache_path):
            if not os.path.exists(path):
                raise SystemExit("Fonts missing: run tools/fetch-fonts.sh first.")
            tt = TTFont(path)
            if axes and "fvar" in tt:
                tt = instancer.instantiateVariableFont(tt, axes)
            tt.flavor = None
            tt.save(cache_path)
        self.tt = TTFont(cache_path)
        data = open(cache_path, "rb").read()
        self.hb_face = hb.Face(hb.Blob(data))
        self.hb_font = hb.Font(self.hb_face)
        self.upm = self.tt["head"].unitsPerEm
        self.order = self.tt.getGlyphOrder()
        self.gs = self.tt.getGlyphSet()
        os2 = self.tt["OS/2"]
        self.ascender = os2.sTypoAscender
        self.descender = os2.sTypoDescender
        self.cap_height = getattr(os2, "sCapHeight", 700) or 700
        self.x_height = getattr(os2, "sxHeight", 500) or 500
        self._paths = {}

    def glyph_path(self, gid):
        if gid not in self._paths:
            name = self.order[gid]
            pen = SVGPathPen(self.gs)
            self.gs[name].draw(pen)
            self._paths[gid] = pen.getCommands()
        return self._paths[gid]

    def shape(self, text, features=None):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        feats = {"kern": True, "liga": True}
        if features:
            feats.update(features)
        hb.shape(self.hb_font, buf, feats)
        return [
            (info.codepoint, pos.x_advance, pos.x_offset, pos.y_offset)
            for info, pos in zip(buf.glyph_infos, buf.glyph_positions)
        ]

    def width(self, text, size, features=None, tracking=0.0):
        glyphs = self.shape(text, features)
        adv = sum(g[1] for g in glyphs)
        return adv * size / self.upm + tracking * size * max(len(glyphs) - 1, 0)


class Doc:
    """Collects glyph defs for one SVG document."""

    def __init__(self, prefix="g"):
        self.prefix = prefix
        self.defs = {}

    def ref(self, face, gid):
        gid_key = f"{self.prefix}{face.key}{gid}"
        if gid_key not in self.defs:
            self.defs[gid_key] = face.glyph_path(gid)
        return gid_key

    def defs_svg(self):
        return "".join(
            f'<path id="{k}" d="{d}"/>' for k, d in self.defs.items() if d
        )

    def text(self, face, text, size, x, y, anchor="start", fill=None,
             features=None, tracking=0.0, attrs="", glyph_attrs=None):
        """Return an SVG <g> of glyph uses. y is the baseline."""
        glyphs = self.shape_positions(face, text, size, features, tracking)
        total = glyphs[-1][1] + glyphs[-1][2] if glyphs else 0
        if anchor == "middle":
            x -= total / 2
        elif anchor == "end":
            x -= total
        s = size / face.upm
        ss = f"{s:.6f}".rstrip("0")
        parts = []
        for i, (gid, gx, _adv, gy) in enumerate(glyphs):
            d = face.glyph_path(gid)
            if not d:
                continue
            ref = self.ref(face, gid)
            extra = glyph_attrs(i) if glyph_attrs else ""
            parts.append(
                f'<use href="#{ref}" transform="translate({_r(x + gx)} {_r(y + gy)}) scale({ss} -{ss})"{extra}/>'
            )
        fill_attr = f' fill="{fill}"' if fill else ""
        return f'<g{fill_attr}{(" " + attrs) if attrs else ""}>' + "".join(parts) + "</g>"

    def shape_positions(self, face, text, size, features=None, tracking=0.0):
        s = size / face.upm
        out = []
        pen_x = 0.0
        for gid, xadv, xoff, yoff in face.shape(text, features):
            out.append((gid, pen_x + xoff * s, xadv * s, -yoff * s))
            pen_x += xadv * s + tracking * size
        # store total advance on last tuple via width calc
        if out:
            last = out[-1]
            out[-1] = (last[0], last[1], last[2], last[3])
        return out


def load_faces():
    A = f"{FONT_DIR}/archivo/package/files/archivo-latin-wdth-normal.woff2"
    K = f"{FONT_DIR}/kalam/package/files"
    faces = {
        "nameX": Face("nameX", A, {"wght": 800, "wdth": 125}),
        "semi": Face("semi", A, {"wght": 600, "wdth": 100}),
        "reg": Face("reg", A, {"wght": 400, "wdth": 100}),
        "med": Face("med", A, {"wght": 500, "wdth": 100}),
        "kalam": Face("kalam", f"{K}/kalam-latin-400-normal.woff2"),
    }
    return faces
