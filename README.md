# Full-Width Slice Exporter for Affinity (eDM / HTML email)

[繁體中文說明](README-zh-Hant.md)

Slice a full-width design into horizontal bands in Affinity and export the
images plus a ready-to-use table-based HTML file — built for HTML email
(eDM) production.

Created in collaboration with muse.ai

## Why

- Affinity's Export Persona slices don't snap to guides, and scripts can't
  read slices or guide positions. This tool works around that: you enter
  the cut Y positions, it does the rest.
- Every cut is snapped up to a multiple of **4px**, so each band height is
  a multiple of 4. In Outlook (which renders HTML with Word's engine,
  4px = exactly 3pt) this prevents the white hairlines that appear between
  image slices.
- Each table cell gets a `bgcolor` sampled from the band's bottom-left
  pixel, so the email still looks right before images load.

## What you get

- `edm-slicer-en.js` — English UI
- `edm-slicer-zh-Hant.js` — Traditional Chinese UI
- Images exported to an `images/` folder inside your chosen output path
- One HTML file (`<table align="center">`, one row per band) in the output path

## Requirements

- Affinity by Canva 3.3 or later, with scripting enabled
- Full-width layouts only (horizontal bands, no columns)

## Install

1. **Enable scripting:** Edit > Settings > Scripting (Mac: Affinity >
   Settings) → turn on **Enable Affinity Scripting**.
2. **Allow file access:** in the same Scripting settings, turn on
   **Access the file system** under Default Permissions, and under
   **File System Access** click **Add** and choose the folder you will
   export to (for example your Desktop).
3. **Import the script:** Window > Scripting > Scripts Library → category
   menu → **Import Script...** → choose the `.afscript` file.
   (Using the `.js` source instead: Script Editor → New Script → paste the
   code → gear icon → turn on **File System** → Save As...)
4. **First run:** Affinity marks every imported script as untrusted and
   shows a warning icon. This is normal for all third-party scripts.
   Click **Trust & Run** once; it will not ask again. The full source code
   (`.js`) is included so you can inspect exactly what it does — it only
   writes image and HTML files to the folder you choose. No network access.

## Usage

1. Create horizontal guides where you want to cut.
2. Open the Guides editor (View > Guides) so you can see the guide
   positions, then run **Full-Width Slice Exporter** from the Scripts Library.
3. Copy the guide Y positions into **Cut Y positions (px)**, top to bottom,
   separated by commas, spaces or new lines.
4. Set the output path, file name prefix and export preset (default `PNG`;
   preset names follow your Affinity UI language, e.g. `JPEG (High quality)`).
5. Click OK. Images land in `<output path>/images/`, the HTML file in
   `<output path>/`.

Notes:

- If the document height is not a multiple of 4, the last band cannot be
  either; the script warns you. Resize the document height to a multiple
  of 4 for a clean result.
- The temporary rectangle the script creates per band is deleted
  automatically; your document is left unchanged.

## Support

Issues and questions: please use this repository's GitHub Issues.

## License

MIT — free to use, modify and share. See [LICENSE](LICENSE).
