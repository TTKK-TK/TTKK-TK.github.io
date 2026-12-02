"""Regenerate the small Bricolage outline subset. Requires fontTools and Brotli."""
from pathlib import Path
import json
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.varLib.instancer import instantiateVariableFont

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "assets" / "personal"
font = TTFont(ASSETS / "bricolage-latin.woff2")
axes = {a.axisTag:a.defaultValue for a in font["fvar"].axes}
if "wght" in axes:
    axes["wght"] = 590
font = instantiateVariableFont(font, axes)
glyphs = font.getGlyphSet()
characters = " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-/°×."
subset = {}
for ch in characters:
    name = font.getBestCmap()[ord(ch)]
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    glyphs[name].draw(pen)
    subset[ch] = [round(glyphs[name].width), pen.getCommands()]
names = [n.toUnicode() for n in font["name"].names if n.nameID == 0]
license_text = (ASSETS / "bricolage-LICENSE.txt").read_text(encoding="utf-8-sig")
license_text = sorted(set(names))[0] + "\n" + license_text if names else license_text
encoded = json.dumps(subset,ensure_ascii=False,sort_keys=True,separators=(",",":"))
out = "// Bricolage Grotesque outlines. Regenerate with build-lettering.py. See fontLicense.\n"
out += f"export const em = {font['head'].unitsPerEm};\n"
out += "export const glyphs = "+encoded+";\n"
out += "export const fontLicense = "+json.dumps(license_text,ensure_ascii=False)+";\n"
(HERE / "lettering.mjs").write_text(out,encoding="utf-8",newline="\n")
