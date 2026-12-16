# tessdata_fast — English LSTM "fast" model (third-party data, unmodified)

| | |
|---|---|
| File | `eng.traineddata` (4,113,088 bytes, SHA-256 `7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2`), byte-identical to the download |
| Source | https://github.com/tesseract-ocr/tessdata_fast (file: https://github.com/tesseract-ocr/tessdata_fast/raw/main/eng.traineddata) |
| License | Apache-2.0 (`LICENSE`, copied from the same repository) |
| Retrieved | 2026-12-16 |

Used by the OCR that reads the numbers and unit words on the axis of a spectrum image (v1.4.4 stop 2). `scripts/prepare-assets.mjs` copies it to `public/tesseract/lang/` at build time; the browser loads it from this site, never from a CDN.
