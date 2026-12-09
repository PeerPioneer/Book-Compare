"""A made-up page of music printed in two impressions, in two copies (0.23.0, for tests/workspace/test_align_worker.py).
Four staves of five lines (the staff impression), notes on and between the lines and a line of words under every staff (the other impression).
In copy 2 the paper is bent a little (smoothly, differently from place to place), the notes and the words stand NOTE_DX, NOTE_DY px away from
where they stand on the staves in copy 1 (the second impression sits differently on this sheet), and one word (MOVED: staff, word) stands
MOVED_DX px further to the right on top of that (it moved on its own). 0.24.0: the notes' impression is also turned a little (TURN), one staff
has a long stretch without notes and words (EMPTY_STAFF, from EMPTY_FROM), and copy 2's staff lines are thin, grey and broken on the right
(from FAINT_FROM), as on Melopoiae pp. 16 and 17 (owner, 9 Dec 2026). Sizes in page pixels (1400 x 2000; the alignment works at 3000 px height,
1.5 times larger). page(copy) returns PNG bytes; the positions are given for the checks."""
import io, math
from PIL import Image, ImageDraw

W, H = 1400, 2000
TOPS = [300, 700, 1100, 1500]
SP = 24                                    # line spacing
X0, X1 = 150, 1250
NOTE_DX, NOTE_DY = 2.0, 5.0                # copy 2: the notes and words against the staves
MOVED, MOVED_DX = (1, 2), 10.0             # copy 2: this word moved on its own as well
TURN = 1.5                                 # 0.24.0: the notes' impression also turned a little: NOTE_DY - TURN at the left edge, + TURN at the right
EMPTY_STAFF, EMPTY_FROM = 2, 700           # 0.24.0: this staff has no notes and no words right of EMPTY_FROM (a long empty stretch)
FAINT_FROM = 950                           # 0.24.0: in copy 2 the staff lines right of this are thin, grey and broken


def bend(x, y):                            # copy 2: the paper's smooth bend
    return 2.0 * math.sin(y / 400.0) + 1.0, 3.0 * math.sin(x / 350.0) + 1.5 * math.cos(y / 500.0)


def note_dy(x):                            # copy 2: how much lower the notes and words stand on the staves here
    return NOTE_DY + TURN * (x - W / 2) / (W / 2)


def notes(s):                              # (x, y) of the notes of staff s (centres)
    t = TOPS[s]
    return [(x, t + ((i * 7 + s * 3) % 9) * SP / 2.0) for i, x in enumerate(range(200, 1200, 46)) if s != EMPTY_STAFF or x < EMPTY_FROM]


def words(s):                              # boxes (x0, y0, x1, y1) of the words under staff s
    y = TOPS[s] + 4 * SP + 52
    out, x, k = [], 180, 0
    while x < (EMPTY_FROM if s == EMPTY_STAFF else 1150):
        w = 70 + (k * 37 + s * 11) % 80
        out.append((x, y - 13, x + w, y + 13)); x += w + 34; k += 1
    return out


def page(copy):
    im = Image.new('L', (W, H), 246)
    d = ImageDraw.Draw(im)
    two = copy == 2
    off = lambda x, y, extra=(0.0, 0.0): ((bend(x, y)[0] if two else 0) + extra[0], (bend(x, y)[1] if two else 0) + extra[1])
    # a heading (part of the second impression)
    hx, hy = off(700, 180, (NOTE_DX, note_dy(700)) if two else (0, 0))
    for i in range(9):
        d.rectangle([520 + i * 40 + hx, 160 + hy, 548 + i * 40 + hx, 200 + hy], fill=30)
    for s, t in enumerate(TOPS):
        for k in range(5):                 # the staff lines (first impression): only the paper's bend
            pts = []
            for x in range(X0, X1 + 1, 8):
                ox, oy = off(x, t + k * SP)
                pts.append((x + ox, t + k * SP + oy))
            if s == EMPTY_STAFF:           # the empty stretch: the lines rise a little and are thinner and broken (in both copies: the same rules)
                pts = [(x, y - max(0.0, x - EMPTY_FROM) * 0.012) for x, y in pts]
            for j in range(len(pts) - 1):
                (xa, ya), (xb, yb) = pts[j], pts[j + 1]
                if two and xa >= FAINT_FROM:      # copy 2, right of FAINT_FROM: thin, grey and broken (a gap every 24 px)
                    if (j * 8) % 24 < 16: d.line([(xa, ya), (xb, yb)], fill=95, width=1)
                elif s == EMPTY_STAFF and xa >= EMPTY_FROM:
                    if (j * 8) % 48 < 40: d.line([(xa, ya), (xb, yb)], fill=30, width=2)
                else:
                    d.line([(xa, ya), (xb, yb)], fill=30, width=3)
        nd = (NOTE_DX, NOTE_DY) if two else (0.0, 0.0)
        for (x, y) in notes(s):            # the notes: lozenges with a stem
            ox, oy = off(x, y, (nd[0], note_dy(x)) if two else nd); cx, cy = x + ox, y + oy
            d.polygon([(cx - 9, cy), (cx, cy - 8), (cx + 9, cy), (cx, cy + 8)], fill=30)
            d.line([(cx + 8, cy), (cx + 8, cy - 40)], fill=30, width=3)
        for k, (a, b, c, e) in enumerate(words(s)):     # the words: letters as short strokes
            extra = (nd[0] + (MOVED_DX if two and (s, k) == MOVED else 0), note_dy((a + c) / 2) if two else 0.0)
            ox, oy = off((a + c) / 2, (b + e) / 2, extra)
            lx, j = a, s * 7 + k * 3                                  # letters of irregular width, gap and height (no repeating pattern)
            while lx < c - 6:
                lw, gap, top = 4 + (j * 5) % 7, 4 + (j * 3) % 6, (j * 7) % 4 * 4
                d.rectangle([lx + ox, b + oy + top, lx + lw + ox, e + oy], fill=30); lx += lw + gap; j += 1
    buf = io.BytesIO(); im.convert('RGB').save(buf, 'PNG')
    return buf.getvalue()


if __name__ == '__main__':
    for c in (1, 2):
        open('/tmp/music_copy%d.png' % c, 'wb').write(page(c))
    print('written /tmp/music_copy1.png, /tmp/music_copy2.png')
