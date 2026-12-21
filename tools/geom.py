"""Small geometry and timing helpers for the SVG builders."""
import math


def catmull_rom(points, tension=0.5):
    """Smooth path through points as cubic Bezier segments: returns 'd' string and segments."""
    segs = []
    n = len(points)
    for i in range(n - 1):
        p0 = points[i - 1] if i > 0 else points[i]
        p1 = points[i]
        p2 = points[i + 1]
        p3 = points[i + 2] if i + 2 < n else points[i + 1]
        t = tension / 3 * 2  # 1/6 * 2 * tension... standard 1/6 when tension .5
        c1 = (p1[0] + (p2[0] - p0[0]) * t / 2, p1[1] + (p2[1] - p0[1]) * t / 2)
        c2 = (p2[0] - (p3[0] - p1[0]) * t / 2, p2[1] - (p3[1] - p1[1]) * t / 2)
        segs.append((p1, c1, c2, p2))
    d = f"M{points[0][0]:.1f} {points[0][1]:.1f}" + "".join(
        f" C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}"
        for (_p1, c1, c2, p2) in segs
    )
    return d, segs


def bez(p0, p1, p2, p3, t):
    u = 1 - t
    return (
        u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
        u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1],
    )


def segments_length(segs, steps=400):
    """Total length and cumulative length at each segment end."""
    total = 0.0
    ends = []
    for s in segs:
        prev = s[0]
        for k in range(1, steps + 1):
            p = bez(*s, k / steps)
            total += math.dist(prev, p)
            prev = p
        ends.append(total)
    return total, ends


def cubic_bezier_ease(x1, y1, x2, y2):
    """CSS cubic-bezier timing function: returns f(x) -> y."""

    def sample(t, a, b):
        return 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t**3

    def f(x):
        lo, hi = 0.0, 1.0
        for _ in range(60):
            mid = (lo + hi) / 2
            if sample(mid, x1, x2) < x:
                lo = mid
            else:
                hi = mid
        return sample((lo + hi) / 2, y1, y2)

    return f


def invert_ease(ease, y):
    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        if ease(mid) < y:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def pct(x):
    return f"{x * 100:.3f}".rstrip("0").rstrip(".") + "%"
