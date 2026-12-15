# FYP Poster

A3 portrait poster (297 x 420 mm) for Chan Hao Hean (TP080141).

- `poster.html` -- source
- `poster.pdf` -- print-ready A3 PDF
- `poster-preview.png` -- quick preview image
- `assets/` -- APU logo, five app screenshots, QR code to the live system

Rebuild the PDF with headless Chrome:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless=new --no-sandbox --disable-setuid-sandbox --disable-gpu \
  --no-pdf-header-footer --user-data-dir=/tmp/chrome-poster \
  --print-to-pdf="$(pwd)/poster.pdf" "file://$(pwd)/poster.html"
```
