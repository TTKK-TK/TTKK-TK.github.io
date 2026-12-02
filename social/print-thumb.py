"""Rasterize the committed first page rather than re-typesetting the portfolio."""
import sys
import pypdfium2 as pdfium

with pdfium.PdfDocument(sys.argv[1]) as doc:
    if len(doc) != 1:
        raise ValueError("Expected the one-page portfolio PDF.")
    doc[0].render(scale=1.5).to_pil().convert("RGB").save(sys.stdout.buffer, "PNG")
