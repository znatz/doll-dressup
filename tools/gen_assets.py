#!/usr/bin/env python3
"""Layered 1024x1024 shojo dress-up assets aligned to one pose."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public" / "assets"
LINE = "#4a3348"
HAIR = "#8d684c"
HAIR_HI = "#d7b48e"
HAIR_SH = "#6a4a34"
WHITE = "#fffaf7"
SKINS = {
    "1": ("#fde0d0", "#f4cbb8"),
    "2": ("#f0c4a4", "#e2aa86"),
    "3": ("#c68662", "#b06e4c"),
}

def svg(body: str, defs: str = "") -> str:
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" '
        f'viewBox="0 0 1024 1024">{defs}{body}</svg>\n'
    )

def P(d, fill, sw=3.4, stroke=LINE, extra=""):
    return (
        f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" '
        f'stroke-linecap="round" stroke-linejoin="round"{extra}/>'
    )

def L(d, stroke=LINE, sw=3):
    return P(d, "none", sw=sw, stroke=stroke)

def E(cx, cy, rx, ry, fill, sw=0, stroke="none", extra=""):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if sw else ""
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}"{s}{extra}/>'

def R(x, y, w, h, fill, rx=0, extra=""):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"{extra}/>'

def write(rel, text):
    p = ROOT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text, encoding="utf-8")

# --- shared anatomy (pose: weight even, image-left hand on hip, image-right arm down) ---

HEAD = (
    "M 512 114 C 578 114 610 158 606 208 C 602 258 568 304 512 314 "
    "C 456 304 422 258 418 208 C 414 158 446 114 512 114 Z"
)
EAR_L = "M 422 196 C 398 190 392 226 420 234 C 432 226 434 206 422 196 Z"
EAR_R = "M 602 196 C 626 190 632 226 604 234 C 592 226 590 206 602 196 Z"
NECK = "M 492 292 L 532 292 L 542 358 L 482 358 Z"

ARM_L = (
    "M 456 360 C 424 382 372 418 348 468 C 336 498 358 534 398 540 "
    "C 422 544 430 518 412 498 C 388 472 384 448 404 424 "
    "C 428 394 456 378 474 366 Z"
)
HAND_L = "M 386 528 C 368 536 362 560 382 570 C 406 580 430 562 424 540 C 418 522 402 518 386 528 Z"
ARM_R = (
    "M 568 362 C 598 392 642 436 650 488 C 656 530 638 572 614 586 "
    "C 596 596 586 574 596 556 C 610 524 612 484 598 452 "
    "C 584 420 566 398 552 376 Z"
)
HAND_R = "M 604 578 C 594 598 610 622 634 618 C 654 612 656 586 634 572 C 620 564 610 566 604 578 Z"

CAMI = (
    "M 466 350 C 452 364 446 408 454 468 L 468 548 L 556 548 L 570 468 "
    "C 578 408 572 364 558 350 C 540 386 484 386 466 350 Z"
)
STRAP_L = "M 478 352 L 496 308 L 508 360 Z"
STRAP_R = "M 546 352 L 528 308 L 516 360 Z"
SHORTS = (
    "M 446 534 C 426 552 420 608 440 668 L 498 674 C 506 644 508 632 512 628 "
    "C 516 632 518 644 526 674 L 584 668 C 604 608 598 552 578 534 Z"
)
LEG_L = "M 476 652 C 466 730 452 810 448 892 L 498 896 C 506 812 508 730 510 652 Z"
LEG_R = "M 514 652 C 522 730 536 810 548 892 L 596 896 C 592 812 578 730 566 652 Z"
FOOT_L = "M 424 900 C 408 928 418 964 486 962 C 508 960 512 924 490 902 Z"
FOOT_R = "M 536 902 C 548 924 552 960 600 962 C 640 964 648 928 616 900 Z"

def base(skin, shadow):
    parts = [
        P(LEG_L, skin), P(LEG_R, skin),
        P(FOOT_L, skin), P(FOOT_R, skin),
        L("M 448 930 Q 460 938 478 932", shadow, 2),
        L("M 576 930 Q 590 938 606 932", shadow, 2),
        P(ARM_L, skin), P(HAND_L, skin),
        P(ARM_R, skin), P(HAND_R, skin),
        P(SHORTS, WHITE),
        L("M 512 548 L 512 640", "#eadfd8", 2),
        P(CAMI, WHITE),
        P(STRAP_L, WHITE, sw=2.4), P(STRAP_R, WHITE, sw=2.4),
        L("M 490 400 Q 512 418 534 400", "#eadfd8", 2),
        P(NECK, skin),
        P(EAR_L, skin, sw=2.6), P(EAR_R, skin, sw=2.6),
        P(HEAD, skin),
        E(512, 300, 36, 10, shadow, extra=' opacity=".35"'),
    ]
    return svg("".join(parts))

def eye(cx, cy, dx=0, dy=0, closed=False, big=False, look=""):
    rx, ry = (20, 22) if big else (17, 19)
    if closed:
        return L(f"M {cx-16} {cy+2} Q {cx} {cy+10} {cx+16} {cy+1}", sw=3.2) + L(
            f"M {cx-8} {cy+4} Q {cx-2} {cy+12} {cx+2} {cy+5}", "#c98498", 1.6
        )
    iris = "#5c3b2e"
    return (
        E(cx, cy, rx, ry, "#fffdfb", sw=3.1, stroke=LINE)
        + E(cx + dx, cy + 2 + dy, rx - 6, ry - 5, iris)
        + E(cx + dx, cy + 5 + dy, 5, 6.2, "#241610")
        + E(cx - 6 + dx, cy - 6 + dy, 4.2, 3.1, "#fff")
        + E(cx + 3 + dx, cy + 1 + dy, 1.7, 1.7, "#fff")
    )

def brow(cx, cy, kind="soft"):
    if kind == "up":
        return L(f"M {cx-16} {cy+4} Q {cx} {cy-8} {cx+16} {cy-2}", sw=3)
    if kind == "worry":
        return L(f"M {cx-16} {cy-2} Q {cx} {cy+6} {cx+14} {cy-6}", sw=3)
    if kind == "shy":
        return L(f"M {cx-14} {cy+2} Q {cx} {cy-2} {cx+14} {cy+4}", sw=2.6)
    return L(f"M {cx-15} {cy+3} Q {cx} {cy-5} {cx+15} {cy+2}", sw=3)

def blush(strong=False):
    op = ".62" if strong else ".5"
    return E(456, 236, 18, 9, "#ff8ea4", extra=f' opacity="{op}"') + E(
        568, 236, 18, 9, "#ff8ea4", extra=f' opacity="{op}"'
    )

def nose():
    return L("M 510 226 Q 516 236 508 238", "#d7a898", 2.2)

def mouth_smile():
    return (
        P("M 490 250 Q 512 278 534 250 Q 522 262 512 262 Q 502 262 490 250 Z", "#e2788c")
        + P("M 496 252 Q 512 262 528 252 Q 512 258 496 252 Z", "#fffaf7", sw=1.4)
    )

def mouth_soft():
    return L("M 496 256 Q 512 270 528 256", "#e2788c", 2.8)

def mouth_o():
    return E(512, 262, 9, 11, "#e2788c", sw=2.4, stroke=LINE) + E(512, 266, 5, 5, "#c45a6e")

def mouth_shy():
    return L("M 500 258 Q 512 264 522 256", "#e2788c", 2.4)

def face_smile():
    return svg(
        brow(470, 176) + brow(554, 176)
        + eye(470, 202) + eye(554, 202)
        + nose() + blush() + mouth_smile()
    )

def face_wink():
    return svg(
        brow(470, 176, "up") + brow(554, 174)
        + eye(470, 204, closed=True) + eye(554, 202)
        + nose() + blush(True) + mouth_soft()
    )

def face_shock():
    return svg(
        brow(470, 170, "worry") + brow(554, 170, "worry")
        + eye(470, 200, big=True, dy=-1) + eye(554, 200, big=True, dy=-1)
        + nose() + blush() + mouth_o()
        + L("M 430 168 L 418 150", sw=2.4) + L("M 594 168 L 608 148", sw=2.4)
    )

def face_sparkle():
    star = (
        L("M 430 168 L 438 184 L 424 178 L 442 176 Z", "#f2c14e", 1.4)
        + E(608, 164, 3, 3, "#f2c14e")
        + E(424, 188, 2, 2, "#f2c14e")
    )
    return svg(
        brow(470, 178, "soft") + brow(554, 178, "soft")
        + eye(470, 204, dx=-1) + eye(554, 204, dx=1)
        + nose() + blush() + mouth_soft() + star
    )

def face_shy():
    return svg(
        brow(470, 182, "shy") + brow(554, 180, "shy")
        + eye(470, 206, dx=-3, dy=3) + eye(554, 206, dx=-3, dy=3)
        + nose() + blush(True) + mouth_shy()
    )

def hair_shine(d):
    return P(d, HAIR_HI, sw=0, stroke="none")

def hb_twin():
    crown = (
        "M 512 72 C 578 72 608 118 596 162 C 572 150 542 156 512 150 "
        "C 482 156 452 150 428 162 C 416 118 446 72 512 72 Z"
    )
    tail_l = (
        "M 408 214 C 332 240 286 340 310 450 C 330 545 392 575 432 540 "
        "C 468 508 462 400 440 310 C 428 260 422 230 408 214 Z"
    )
    tail_r = (
        "M 616 214 C 692 240 738 340 714 450 C 694 545 632 575 592 540 "
        "C 556 508 562 400 584 310 C 596 260 602 230 616 214 Z"
    )
    return svg(
        P(tail_l, HAIR) + P(tail_r, HAIR) + P(crown, HAIR)
        + hair_shine("M 468 96 Q 512 82 560 104 Q 520 116 468 108 Z")
        + hair_shine("M 348 360 Q 372 320 400 360 Q 378 430 356 410 Z")
        + hair_shine("M 676 360 Q 652 320 624 360 Q 646 430 668 410 Z")
        + E(400, 230, 16, 12, HAIR_SH, extra=' opacity=".28"')
        + E(624, 230, 16, 12, HAIR_SH, extra=' opacity=".28"')
    )

def hb_long():
    mass = (
        "M 512 68 C 586 70 622 128 608 178 C 648 230 668 470 644 680 "
        "C 624 770 568 800 512 792 C 456 800 400 770 380 680 "
        "C 356 470 376 230 416 178 C 402 128 438 68 512 68 Z"
    )
    return svg(
        P(mass, HAIR)
        + hair_shine("M 470 98 Q 512 80 572 108 Q 524 122 470 112 Z")
        + L("M 400 360 Q 378 520 404 700", HAIR_HI, 7)
        + L("M 624 360 Q 650 540 624 710", HAIR_SH, 3)
    )

def hb_sidepony():
    crown = (
        "M 512 72 C 598 74 634 136 620 196 C 590 230 540 236 512 228 "
        "C 470 236 430 220 424 180 C 410 120 450 72 512 72 Z"
    )
    pony = (
        "M 600 200 C 690 220 760 300 742 420 C 726 540 650 600 590 560 "
        "C 560 536 575 470 600 400 C 618 340 600 260 600 200 Z"
    )
    return svg(
        P(pony, HAIR) + P(crown, HAIR)
        + hair_shine("M 470 102 Q 520 84 575 112 Q 524 126 470 114 Z")
        + E(612, 196, 22, 16, HAIR_SH, extra=' opacity=".35"')
        + P("M 590 188 C 640 176 668 210 620 214 C 600 200 592 192 590 188 Z", "#f4b4c4", sw=2)
    )

def hb_hime():
    mass = (
        "M 512 68 C 584 70 618 130 606 180 C 630 230 644 500 630 700 "
        "C 616 770 564 800 512 792 C 460 800 408 770 394 700 "
        "C 380 500 394 230 418 180 C 406 130 440 68 512 68 Z"
    )
    return svg(
        P(mass, HAIR)
        + hair_shine("M 472 100 Q 512 84 560 108 Q 520 118 472 110 Z")
        + L("M 430 280 L 418 740", HAIR_SH, 2.2)
        + L("M 594 280 L 606 740", HAIR_SH, 2.2)
    )

def hb_braid():
    crown = (
        "M 512 74 C 592 76 628 138 614 198 C 580 228 540 230 512 222 "
        "C 480 230 436 220 430 176 C 418 118 456 74 512 74 Z"
    )
    def braid(x, side):
        s = side
        blobs = []
        y = 230
        for i in range(7):
            blobs.append(E(x + s * (i % 2) * 8, y, 18, 14, HAIR, sw=2.2, stroke=LINE))
            y += 36
        blobs.append(P(
            f"M {x-10} {y-10} Q {x} {y+28} {x+12} {y-6}", "#f4b4c4", sw=2
        ))
        return "".join(blobs)
    return svg(braid(400, 1) + braid(624, -1) + P(crown, HAIR) + hair_shine("M 474 104 Q 512 88 556 110"))

def hf_bob():
    bangs = (
        "M 444 132 C 456 108 568 108 580 132 C 586 160 556 176 512 170 "
        "C 468 176 438 160 444 132 Z"
    )
    side_l = "M 424 188 C 392 214 386 280 414 324 C 434 340 458 308 450 258 C 446 220 438 198 424 188 Z"
    side_r = "M 600 188 C 632 214 638 280 610 324 C 590 340 566 308 574 258 C 578 220 586 198 600 188 Z"
    return svg(P(side_l, HAIR) + P(side_r, HAIR) + P(bangs, HAIR) + hair_shine("M 478 128 Q 512 116 548 132"))

def hf_sweep():
    bangs = (
        "M 446 150 C 480 112 610 124 598 168 C 560 186 500 180 468 166 "
        "C 446 176 434 164 446 150 Z"
    )
    strand = "M 598 186 C 642 220 646 310 612 346 C 590 360 572 322 586 270 C 596 230 592 200 598 186 Z"
    return svg(P(strand, HAIR) + P(bangs, HAIR) + hair_shine("M 490 136 Q 540 118 586 150"))

def hf_center():
    bangs = (
        "M 446 140 C 478 114 500 146 512 162 C 524 146 546 114 578 140 "
        "C 584 164 552 176 512 170 C 472 176 440 164 446 140 Z"
    )
    sl = "M 426 190 C 398 226 394 300 424 334 C 444 348 460 312 448 262 C 442 220 438 200 426 190 Z"
    sr = "M 598 190 C 626 226 630 300 600 334 C 580 348 564 312 576 262 C 582 220 586 200 598 190 Z"
    return svg(P(sl, HAIR) + P(sr, HAIR) + P(bangs, HAIR))

def hf_blunt():
    bangs = "M 448 128 C 448 112 576 112 576 140 L 566 172 L 458 172 Z"
    sl = "M 428 196 C 402 230 394 420 416 560 C 430 588 456 556 446 420 C 442 300 448 220 428 196 Z"
    sr = "M 596 196 C 622 230 630 420 608 560 C 594 588 568 556 578 420 C 582 300 576 220 596 196 Z"
    return svg(P(sl, HAIR) + P(sr, HAIR) + P(bangs, HAIR) + hair_shine("M 470 132 L 520 124 L 555 136 L 530 146 L 470 140 Z"))

def top_sailor():
    body = (
        "M 448 348 C 430 364 424 430 436 500 L 452 560 L 572 560 L 588 500 "
        "C 600 430 594 364 576 348 C 548 390 476 390 448 348 Z"
    )
    collar = (
        "M 470 360 L 512 470 L 554 360 L 590 392 L 512 520 L 434 392 Z"
    )
    scarf = "M 500 400 L 512 470 L 524 400 L 536 520 L 512 500 L 488 520 Z"
    sleeve_l = "M 450 360 C 400 370 378 410 392 440 C 410 456 446 430 456 392 Z"
    sleeve_r = "M 574 360 C 624 370 646 410 632 440 C 614 456 578 430 568 392 Z"
    return svg(
        P(sleeve_l, WHITE) + P(sleeve_r, WHITE)
        + P(body, WHITE) + P(collar, "#2c3e6e")
        + L("M 458 378 L 512 492 L 566 378", "#f4f7fb", 5)
        + P(scarf, "#d64545")
        + L("M 470 520 Q 512 540 554 520", "#eadfd8", 2)
    )

def top_hoodie():
    body = (
        "M 438 356 C 424 378 420 470 432 560 L 448 640 L 576 640 L 592 560 "
        "C 604 470 600 378 586 356 C 556 400 468 400 438 356 Z"
    )
    sleeve_l = "M 446 372 C 372 396 348 490 376 555 C 398 574 436 524 442 450 Z"
    sleeve_r = "M 578 372 C 652 396 676 490 648 555 C 626 574 588 524 582 450 Z"
    rib = "M 448 612 H 576 V 644 H 448 Z"
    pocket = "M 470 500 H 554 C 554 548 512 560 512 560 C 512 560 470 548 470 500 Z"
    return svg(
        P(sleeve_l, "#f4e4f0") + P(sleeve_r, "#f4e4f0")
        + P(body, "#f7eef8")
        + P("M 458 356 Q 512 330 566 356 Q 512 392 458 356 Z", "#f3e0ee")
        + P(rib, "#e7d0ea", sw=2.4)
        + L("M 470 500 H 554", LINE, 2.4)
        + P(pocket, "#fff5fb", sw=2.2)
        + L("M 400 530 Q 378 545 390 558", "#e7d0ea", 6)
        + L("M 624 530 Q 646 545 634 558", "#e7d0ea", 6)
        + E(512, 430, 7, 9, "#f4b4c4", sw=2, stroke=LINE)
    )

def top_blouse():
    body = (
        "M 454 352 C 438 370 434 450 448 530 L 470 575 L 554 575 L 576 530 "
        "C 590 450 586 370 570 352 C 544 392 480 392 454 352 Z"
    )
    sleeve_l = "M 456 360 C 400 372 372 420 400 470 C 424 492 458 450 464 400 Z"
    sleeve_r = "M 568 360 C 624 372 652 420 624 470 C 600 492 566 450 560 400 Z"
    bow = "M 512 390 L 470 360 L 486 410 L 450 440 L 512 414 L 574 440 L 538 410 L 554 360 Z"
    ruffle = "M 448 555 Q 470 580 490 555 Q 512 582 534 555 Q 554 580 576 555"
    return svg(
        P(sleeve_l, "#fde7ef") + P(sleeve_r, "#fde7ef")
        + P(body, "#fde7ef")
        + L(ruffle, "#f7c5d4", 6)
        + P(bow, "#e7a0b4")
        + E(512, 400, 8, 8, "#d27b96", sw=2, stroke=LINE)
    )

def top_cardigan():
    # open cardigan, camisole shows in the middle gap (gap is no fill)
    left = "M 430 350 C 400 380 392 500 410 640 L 470 650 L 490 400 L 470 352 Z"
    right = "M 594 350 C 624 380 632 500 614 640 L 554 650 L 534 400 L 554 352 Z"
    sleeve_l = "M 446 360 C 380 380 350 460 378 530 C 400 552 440 500 448 430 Z"
    sleeve_r = "M 578 360 C 644 380 674 460 646 530 C 624 552 584 500 576 430 Z"
    return svg(
        P(sleeve_l, "#f6c9d6") + P(sleeve_r, "#f6c9d6")
        + P(left, "#f6c9d6") + P(right, "#f6c9d6")
        + E(452, 470, 6, 6, "#fff", sw=2, stroke=LINE)
        + E(452, 510, 6, 6, "#fff", sw=2, stroke=LINE)
        + E(572, 470, 6, 6, "#fff", sw=2, stroke=LINE)
        + E(572, 510, 6, 6, "#fff", sw=2, stroke=LINE)
    )

def top_blazer():
    body = (
        "M 440 348 C 422 370 418 450 434 530 L 468 548 L 496 430 L 512 500 "
        "L 528 430 L 556 548 L 590 530 C 606 450 602 370 584 348 "
        "C 554 388 470 388 440 348 Z"
    )
    sleeve_l = "M 448 358 C 390 374 364 440 390 498 C 410 516 448 468 456 400 Z"
    sleeve_r = "M 576 358 C 634 374 660 440 634 498 C 614 516 576 468 568 400 Z"
    return svg(
        P(sleeve_l, "#2f3f68") + P(sleeve_r, "#2f3f68")
        + P(body, "#2f3f68")
        + P("M 476 360 L 512 455 L 496 430 Z", WHITE, sw=2)
        + P("M 548 360 L 512 455 L 528 430 Z", WHITE, sw=2)
        + E(512, 470, 5, 5, "#d7b15a", sw=1.5, stroke=LINE)
    )

def top_offshoulder():
    body = (
        "M 430 430 C 424 470 430 540 448 600 L 576 600 C 594 540 600 470 594 430 "
        "C 560 450 464 450 430 430 Z"
    )
    sleeve_l = "M 400 400 C 360 420 350 470 378 500 C 400 512 440 470 430 430 Z"
    sleeve_r = "M 624 400 C 664 420 674 470 646 500 C 624 512 584 470 594 430 Z"
    return svg(
        P(sleeve_l, "#e4d4f4") + P(sleeve_r, "#e4d4f4")
        + P(body, "#e4d4f4")
        + L("M 448 448 Q 512 468 576 448", "#c9b0e4", 3)
        + L("M 470 520 Q 512 532 554 520", "#fff", 2)
    )

def bot_plaid():
    skirt = (
        "M 430 528 C 400 560 360 700 392 748 L 632 748 C 664 700 624 560 594 528 Z"
    )
    return svg(
        P(skirt, "#6d513c")
        + L("M 450 540 L 430 740", "#e6d2a8", 3)
        + L("M 500 532 L 490 746", "#e6d2a8", 3)
        + L("M 548 532 L 560 746", "#2c3e6e", 3)
        + L("M 590 540 L 620 740", "#2c3e6e", 3)
        + L("M 400 620 H 650", "#e6d2a8", 3)
        + L("M 390 690 H 650", "#2c3e6e", 3)
        + L("M 512 528 L 512 748", LINE, 2)
    )

def bot_denim():
    shorts = (
        "M 444 528 C 424 548 418 620 440 690 L 496 700 L 512 640 L 528 700 "
        "L 584 690 C 606 620 600 548 580 528 Z"
    )
    return svg(
        P(shorts, "#7eb6d6")
        + L("M 470 560 H 500", "#f4fbff", 3)
        + L("M 524 560 H 554", "#f4fbff", 3)
        + P("M 492 548 H 532 V 620 H 512 L 492 600 Z", "#5f93b4", sw=2)
        + E(478, 640, 4, 4, "#f2d36b", sw=1.4, stroke=LINE)
        + E(546, 640, 4, 4, "#f2d36b", sw=1.4, stroke=LINE)
    )

def bot_tier():
    a = "M 436 528 C 400 560 392 620 430 640 L 594 640 C 632 620 624 560 588 528 Z"
    b = "M 410 630 C 370 660 360 730 420 756 L 604 756 C 664 730 654 660 614 630 Z"
    return svg(P(b, "#f3d5de") + P(a, "#f7e3ea") + L("M 440 700 Q 512 724 584 700", "#fff", 3))

def bot_longpleat():
    skirt = "M 448 524 C 430 600 400 860 430 900 L 594 900 C 624 860 594 600 576 524 Z"
    lines = "".join(L(f"M {x} 530 L {x + (x-512)//8} 896", "#243056", 2) for x in range(460, 580, 24))
    return svg(P(skirt, "#2f3f74") + lines)

def bot_pants():
    l = "M 448 528 C 424 560 430 760 446 900 L 508 900 L 512 640 L 500 540 Z"
    r = "M 576 528 C 600 560 594 760 578 900 L 516 900 L 512 640 L 524 540 Z"
    return svg(
        P(l, "#f3e2c8") + P(r, "#f3e2c8")
        + L("M 470 560 Q 480 700 468 880", "#e2cba8", 2)
        + L("M 554 560 Q 544 700 556 880", "#e2cba8", 2)
    )

def bot_skort():
    skirt = "M 438 528 C 410 560 400 680 440 710 L 584 710 C 624 680 614 560 586 528 Z"
    return svg(
        P(skirt, "#f7f4ef")
        + L("M 512 528 L 500 710", "#e4ddd4", 2)
        + L("M 470 540 L 456 706", "#e4ddd4", 2)
        + L("M 554 540 L 568 706", "#e4ddd4", 2)
        + P("M 470 528 H 554 L 544 548 H 480 Z", "#7eb6d6", sw=2)
    )

def shoe_loafer():
    sock_l = "M 436 860 H 500 V 910 H 430 C 424 880 428 860 436 860 Z"
    sock_r = "M 536 860 H 608 V 910 H 530 C 528 880 530 860 536 860 Z"
    fl = "M 408 918 C 400 948 430 978 500 968 C 520 962 516 930 490 918 Z"
    fr = "M 530 918 C 544 930 540 962 590 972 C 650 978 668 948 640 918 Z"
    return svg(
        P(sock_l, WHITE, sw=2.4) + P(sock_r, WHITE, sw=2.4)
        + P(fl, "#6b422c") + P(fr, "#6b422c")
        + L("M 430 934 H 490", "#d7b15a", 3)
        + L("M 560 934 H 630", "#d7b15a", 3)
    )

def shoe_sneaker():
    fl = "M 404 910 C 392 940 424 982 508 970 C 528 964 520 924 488 912 Z"
    fr = "M 528 912 C 548 924 544 966 600 976 C 668 984 684 942 648 910 Z"
    return svg(
        P(fl, "#f4f1ea") + P(fr, "#f4f1ea")
        + L("M 430 934 Q 470 924 500 940", "#c5bfb6", 4)
        + L("M 560 934 Q 610 924 650 942", "#c5bfb6", 4)
        + P("M 470 948 H 500 V 966 H 460 Z", "#e07a8a", sw=1.6)
        + P("M 590 950 H 630 V 970 H 580 Z", "#e07a8a", sw=1.6)
    )

def shoe_boot():
    fl = "M 426 868 C 410 888 406 948 428 970 C 472 982 510 966 502 928 L 494 868 Z"
    fr = "M 534 868 L 546 928 C 552 966 596 984 640 970 C 662 948 656 888 622 868 Z"
    return svg(
        P(fl, "#b7a18e") + P(fr, "#b7a18e")
        + L("M 444 900 H 494", "#6d5b4c", 4)
        + L("M 556 900 H 616", "#6d5b4c", 4)
    )

def shoe_mary():
    sock_l = "M 438 868 H 498 V 916 H 432 Z"
    sock_r = "M 540 868 H 606 V 916 H 532 Z"
    fl = "M 412 916 C 404 946 430 976 498 966 C 516 958 512 928 488 916 Z"
    fr = "M 534 916 C 548 928 546 960 596 970 C 652 976 666 946 640 916 Z"
    return svg(
        P(sock_l, WHITE, sw=2) + P(sock_r, WHITE, sw=2)
        + P(fl, "#3d2a28") + P(fr, "#3d2a28")
        + L("M 450 900 Q 470 880 490 916", "#3d2a28", 4)
        + L("M 560 916 Q 590 880 610 900", "#3d2a28", 4)
    )

def shoe_ballet():
    fl = "M 416 922 C 408 948 436 972 500 962 C 518 956 512 930 488 920 Z"
    fr = "M 534 920 C 552 930 548 956 598 966 C 654 972 666 948 638 922 Z"
    return svg(
        P(fl, "#f3b7c8") + P(fr, "#f3b7c8")
        + E(470, 934, 6, 4, "#fff", extra=' opacity=".8"')
        + E(590, 934, 6, 4, "#fff", extra=' opacity=".8"')
    )

def acc_cat():
    band = "M 430 150 Q 512 132 594 150"
    ear_l = "M 450 150 L 430 78 L 500 142 Z"
    ear_r = "M 574 150 L 594 78 L 524 142 Z"
    inn_l = "M 456 140 L 446 96 L 488 136 Z"
    inn_r = "M 568 140 L 578 96 L 536 136 Z"
    return svg(L(band, LINE, 8) + P(ear_l, "#2b2430") + P(ear_r, "#2b2430") + P(inn_l, "#f3b7c8", sw=1.5) + P(inn_r, "#f3b7c8", sw=1.5))

def acc_glasses():
    return svg(
        E(470, 202, 28, 22, "none", sw=4, stroke="#6b422c")
        + E(554, 202, 28, 22, "none", sw=4, stroke="#6b422c")
        + L("M 498 202 H 526", "#6b422c", 4)
        + L("M 442 198 L 424 192", "#6b422c", 4)
        + L("M 582 198 L 604 192", "#6b422c", 4)
    )

def acc_bows():
    def bow(cx, cy, color):
        return P(
            f"M {cx} {cy} L {cx-28} {cy-16} L {cx-18} {cy+6} L {cx-30} {cy+18} "
            f"L {cx} {cy+4} L {cx+30} {cy+18} L {cx+18} {cy+6} L {cx+28} {cy-16} Z",
            color,
        ) + E(cx, cy, 6, 6, "#fff", sw=1.6, stroke=LINE)
    return svg(bow(430, 168, "#c9c3cc") + bow(598, 176, "#f3b7c8"))

def acc_beret():
    return svg(
        E(512, 124, 62, 20, "#3d4f86", sw=3, stroke=LINE)
        + E(488, 110, 36, 20, "#3d4f86", sw=3, stroke=LINE)
        + E(528, 100, 7, 7, "#e07a8a", sw=2, stroke=LINE)
    )

def acc_choker():
    return svg(
        P("M 478 330 Q 512 348 546 330 L 542 344 Q 512 362 482 344 Z", "#2b2430")
        + P("M 512 348 L 500 366 L 512 378 L 524 366 Z", "#f2d36b", sw=1.6)
    )

def acc_flower():
    petals = "".join(
        E(512 + int(__import__("math").cos(i) * 16), 168 + int(__import__("math").sin(i) * 14), 10, 8, "#f7c1d4", sw=1.5, stroke=LINE)
        for i in [0, 1.1, 2.2, 3.3, 4.4, 5.4]
    )
    return svg(petals + E(430, 170, 14, 14, "#f7c1d4", sw=2, stroke=LINE) + E(430, 170, 5, 5, "#f2d36b"))

def bg_sakura():
    defs = (
        '<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#cfe8fb"/><stop offset=".55" stop-color="#f8d5e4"/>'
        '<stop offset="1" stop-color="#f3e2c4"/></linearGradient></defs>'
    )
    petals = "".join(
        E(x, y, 7, 4, "#f7b7cc", extra=' opacity=".85"')
        for x, y in [(80, 80), (140, 160), (200, 60), (860, 90), (920, 200), (760, 40), (300, 120), (640, 70)]
    )
    return svg(
        R(0, 0, 1024, 1024, "url(#s)")
        + P("M 0 760 Q 200 700 360 780 T 700 740 T 1024 800 V 1024 H 0 Z", "#d7ecc8", sw=0, stroke="none")
        + P("M 180 780 L 220 420 L 280 780 Z", "#6e9a62", sw=0, stroke="none")
        + P("M 760 800 L 820 380 L 900 800 Z", "#6e9a62", sw=0, stroke="none")
        + E(220, 430, 90, 50, "#f6b7cc", sw=0, stroke="none")
        + E(820, 400, 100, 56, "#f6b7cc", sw=0, stroke="none")
        + R(430, 460, 160, 200, "#f7f1e8", rx=6)
        + R(470, 500, 40, 70, "#9fd0ea")
        + R(540, 500, 30, 50, "#9fd0ea")
        + P("M 400 460 L 512 390 L 624 460 Z", "#e07a8a", sw=0, stroke="none")
        + petals,
        defs,
    )

def bg_sunset():
    defs = (
        '<defs><linearGradient id="u" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#f7a35a"/><stop offset=".45" stop-color="#f47ca8"/>'
        '<stop offset="1" stop-color="#6a5ac8"/></linearGradient></defs>'
    )
    return svg(
        R(0, 0, 1024, 1024, "url(#u)")
        + E(740, 280, 70, 70, "#ffe1a8", extra=' opacity=".95"')
        + R(0, 700, 1024, 324, "#6d5a8e", extra=' opacity=".0"')
        + P("M 0 820 H 1024", "#f7f1e8", 8)
        + L("M 80 820 V 980 M 200 820 V 980 M 824 820 V 980 M 944 820 V 980", "#f7f1e8", 6)
        + P("M 80 640 H 280 V 820 H 80 Z", "#5b4a78", sw=0, stroke="none")
        + P("M 760 600 H 980 V 820 H 760 Z", "#4c3d68", sw=0, stroke="none")
        + E(140, 700, 16, 22, "#ffe08a", extra=' opacity=".7"')
        + E(220, 720, 16, 22, "#ffe08a", extra=' opacity=".5"'),
        defs,
    )

def bg_night():
    defs = (
        '<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#141838"/><stop offset="1" stop-color="#2a2158"/></linearGradient></defs>'
    )
    stars = "".join(
        E(x, y, r, r, "#fff6d2")
        for x, y, r in [
            (80, 70, 2), (140, 120, 1.5), (220, 60, 2.4), (300, 140, 1.4),
            (420, 80, 2), (640, 50, 1.6), (720, 130, 2.2), (860, 70, 1.5),
            (940, 150, 2), (560, 160, 1.3), (180, 200, 1.2), (800, 40, 2),
        ]
    )
    return svg(
        R(0, 0, 1024, 1024, "url(#n)")
        + E(760, 150, 36, 36, "#f6f1c9")
        + E(774, 140, 30, 30, "#141838")
        + P("M 0 780 L 120 640 L 180 780 Z", "#100e22", sw=0, stroke="none")
        + P("M 160 780 L 260 560 L 340 780 Z", "#16122c", sw=0, stroke="none")
        + P("M 700 780 L 820 520 L 960 780 Z", "#120e24", sw=0, stroke="none")
        + R(300, 700, 40, 80, "#1b1733")
        + E(320, 740, 6, 8, "#ffe08a", extra=' opacity=".8"')
        + stars,
        defs,
    )

def bg_class():
    return svg(
        R(0, 0, 1024, 1024, "#f6efe4")
        + R(0, 0, 1024, 80, "#efe2cf")
        + R(80, 120, 420, 300, "#b9ddf2", rx=8)
        + L("M 290 120 V 420 M 80 270 H 500", "#f7f1e8", 8)
        + P("M 560 180 H 960 V 460 H 560 Z", "#3d6b4f", sw=0, stroke="none")
        + L("M 600 240 H 900 M 600 290 H 860 M 600 340 H 820", "#e7f6ea", 4)
        + R(0, 860, 1024, 164, "#e7d3b0")
        + E(860, 700, 50, 16, "#d8c09a")  # desk hint low, away from doll center-bottom is ok
    )

def bg_cafe():
    defs = (
        '<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#f3d7b0"/><stop offset="1" stop-color="#e7b98a"/></linearGradient></defs>'
    )
    return svg(
        R(0, 0, 1024, 1024, "url(#c)")
        + R(620, 80, 320, 420, "#9fd0ea", rx=10)
        + L("M 780 80 V 500 M 620 280 H 940", "#f7f1e8", 8)
        + P("M 40 200 H 280 V 520 H 40 Z", "#6b3a3a", sw=0, stroke="none")
        + L("M 70 250 H 250 M 70 300 H 230 M 70 350 H 200", "#f2d3a8", 3)
        + R(0, 820, 1024, 204, "#c47a4a")
        + E(180, 250, 40, 40, "#f7e7c8", sw=4, stroke="#6b422c")
        + E(200, 780, 70, 18, "#a85b32"),
        defs,
    )

def bg_train():
    defs = (
        '<defs><linearGradient id="t" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#7f8ea8"/><stop offset="1" stop-color="#d7e2ee"/></linearGradient></defs>'
    )
    return svg(
        R(0, 0, 1024, 1024, "#d5dbe3")
        + R(70, 70, 884, 760, "url(#t)", rx=18)
        + L("M 512 70 V 830", "#eef2f6", 14)
        + L("M 70 420 H 954", "#eef2f6", 10)
        + P("M 120 520 Q 220 480 300 560 T 460 540", "#9bb58a", sw=0, stroke="none")
        + P("M 560 500 Q 700 460 860 560 T 940 520", "#8eaf98", sw=0, stroke="none")
        + E(200, 160, 36, 36, "#fff6d8", extra=' opacity=".9"')
        + R(0, 860, 1024, 164, "#c5ccd4")
        + R(80, 900, 864, 28, "#b0b8c2", rx=8),
        defs,
    )

ITEMS = []

def add(cat, num, name, builder, default=False):
    rel = f"{cat}/{num}.svg"
    write(rel, builder())
    item = {
        "id": f"{cat}_{num}",
        "category": cat,
        "name": name,
        "src": f"assets/{rel}",
        "conflicts": [],
    }
    if default:
        item["tags"] = ["default"]
    ITEMS.append(item)

def main():
    for n, (skin, shadow) in SKINS.items():
        write(f"base/{n}.svg", base(skin, shadow))
    names = {"1": "フェア", "2": "ナチュラル", "3": "ディープ"}
    for n, name in names.items():
        item = {
            "id": f"base_{n}", "category": "base", "name": name,
            "src": f"assets/base/{n}.svg", "conflicts": [],
        }
        if n == "1":
            item["tags"] = ["default"]
        ITEMS.append(item)

    add("bg", "1", "さくら", bg_sakura, True)
    add("bg", "2", "ゆうやけ", bg_sunset)
    add("bg", "3", "よる", bg_night)
    add("bg", "4", "教室", bg_class)
    add("bg", "5", "喫茶", bg_cafe)
    add("bg", "6", "電車", bg_train)

    add("hair_back", "1", "ツインテール", hb_twin, True)
    add("hair_back", "2", "ロングウェーブ", hb_long)
    add("hair_back", "3", "サイドポニー", hb_sidepony)
    add("hair_back", "4", "ストレートロング", hb_hime)
    add("hair_back", "5", "三つ編み", hb_braid)

    add("hair_front", "1", "ボブ", hf_bob, True)
    add("hair_front", "2", "サイド分け", hf_sweep)
    add("hair_front", "3", "センター分け", hf_center)
    add("hair_front", "4", "姫ぱっつん", hf_blunt)

    add("tops", "1", "セーラー服", top_sailor, True)
    add("tops", "2", "パーカー", top_hoodie)
    add("tops", "3", "ブラウス", top_blouse)
    add("tops", "4", "カーディガン", top_cardigan)
    add("tops", "5", "ブレザー", top_blazer)
    add("tops", "6", "オフショル", top_offshoulder)

    add("bottoms", "1", "チェックスカート", bot_plaid, True)
    add("bottoms", "2", "デニムショーパン", bot_denim)
    add("bottoms", "3", "ティアードスカート", bot_tier)
    add("bottoms", "4", "ロングプリーツ", bot_longpleat)
    add("bottoms", "5", "ワイドパンツ", bot_pants)
    add("bottoms", "6", "スコート", bot_skort)

    add("face", "1", "にこ", face_smile, True)
    add("face", "2", "ウインク", face_wink)
    add("face", "3", "あわて", face_shock)
    add("face", "4", "きらきら", face_sparkle)
    add("face", "5", "てれ", face_shy)

    add("shoes", "1", "ローファー", shoe_loafer, True)
    add("shoes", "2", "スニーカー", shoe_sneaker)
    add("shoes", "3", "ブーツ", shoe_boot)
    add("shoes", "4", "ストラップ", shoe_mary)
    add("shoes", "5", "バレエ", shoe_ballet)

    add("accessory", "1", "ねこみみ", acc_cat)
    add("accessory", "2", "めがね", acc_glasses)
    add("accessory", "3", "リボン", acc_bows)
    add("accessory", "4", "ベレー", acc_beret)
    add("accessory", "5", "ハートチョーカー", acc_choker)
    add("accessory", "6", "花飾り", acc_flower)

    import json
    manifest = {
        "version": "1.1.0",
        "canvas": {"width": 1024, "height": 1024},
        "categories": [
            {"id": "bg", "label": "背景", "zIndex": 0, "required": True, "allowNone": False},
            {"id": "hair_back", "label": "後ろ髪", "zIndex": 5, "required": False, "allowNone": True},
            {"id": "base", "label": "素体", "zIndex": 10, "required": True, "allowNone": False},
            {"id": "bottoms", "label": "ボトムス", "zIndex": 30, "required": False, "allowNone": True},
            {"id": "tops", "label": "トップス", "zIndex": 40, "required": False, "allowNone": True},
            {"id": "face", "label": "表情", "zIndex": 50, "required": True, "allowNone": False},
            {"id": "hair_front", "label": "前髪", "zIndex": 60, "required": False, "allowNone": True},
            {"id": "shoes", "label": "靴", "zIndex": 70, "required": False, "allowNone": True},
            {"id": "accessory", "label": "小物", "zIndex": 80, "required": False, "allowNone": True},
        ],
        "items": ITEMS,
    }
    (ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("wrote", len(ITEMS), "items")

if __name__ == "__main__":
    main()
