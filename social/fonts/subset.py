"""Prepare build-time OFL font subsets. This is only needed when changing the character inventory."""

import argparse
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
DEST = Path(__file__).resolve().parent


def prepare(source, target, family, characters):
    font = TTFont(source, recalcTimestamp=False)
    if "fvar" in font:
        font = instantiateVariableFont(font, {"wght": 720}, inplace=True)
    font.flavor = None
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_legacy = True
    options.name_languages = ["*"]
    keep = subset.Subsetter(options=options)
    keep.populate(text=characters)
    keep.subset(font)
    ps = family.replace(" ", "") + "-Bold"
    for rec in font["name"].names:
        replacements = {
            1: family,
            2: "Bold",
            3: ps,
            4: family + " Bold",
            6: ps,
            16: family,
            17: "Bold",
            25: ps,
        }
        if rec.nameID in replacements:
            rec.string = replacements[rec.nameID].encode(
                rec.getEncoding(), errors="replace"
            )
    if "CFF " in font:
        cff = font["CFF "].cff
        top = cff.topDictIndex[0]
        cff.fontNames = [ps]
        top.FullName = family + " Bold"
        top.FamilyName = family
    font.recalcTimestamp = False
    font.save(target)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--cjk",
        required=True,
        type=Path,
        help="Noto Sans SC Bold, Adobe/Google version 2.002 (OpenType)",
    )
    parser.add_argument("--sections-only", action="store_true", help="Build the separate section-card CJK subset")
    args = parser.parse_args()
    chars = "".join(chr(c) for c in range(32, 127)) + "−→×·°"
    if args.sections_only:
        for path in [ROOT / "social/sections.json", ROOT / "social/render-sections.mjs"]:
            chars += path.read_text(encoding="utf8")
        prepare(args.cjk, DEST / "section-sc.otf", "Portfolio Specimen SC", chars)
        return
    for path in [ROOT / "social/catalog.json", ROOT / "social/render.py"]:
        chars += path.read_text(encoding="utf8")
    prepare(args.cjk, DEST / "specimen-sc.otf", "Field Specimen SC", chars)
    prepare(
        ROOT / "assets/personal/bricolage-latin.woff2",
        DEST / "specimen-latin.ttf",
        "Field Specimen Latin",
        chars,
    )


if __name__ == "__main__":
    main()
