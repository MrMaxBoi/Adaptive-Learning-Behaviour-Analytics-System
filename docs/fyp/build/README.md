# Word build

`build.py` assembles the chapter sources in `docs/fyp/` into one Markdown file
and converts it to `FYP-DRAFT.docx` with Pandoc.

## Run

```bash
python3 docs/fyp/build/build.py
```

Outputs, both in this folder:

| File | What it is |
|---|---|
| `assembled.md` | Every written section, in document order, with absolute image paths |
| `FYP-DRAFT.docx` | The Word draft: A4, Times New Roman 12 pt, 1.5 spacing, 40 mm left margin, header (name and TP number), footer (page number and university) |

Both are generated; the `.docx` is gitignored because it is rebuilt from source.

## What the draft contains

Front matter (title page and a one-page status table), the abstract, and
Chapters 4, 5 and 6 with their figures. Chapters 1-3, the references and the
appendices are not written as Markdown yet and are therefore absent.

Sections that exist only as diagrams (4.2.4 sequence, 4.4.1 wireframe
descriptions) appear as short "To be assembled" placeholders, so the structure
is visible without pretending those pages are finished. Section 4.2.3 activity
diagrams are complete and read from `docs/fyp/ch4/activity-diagrams.md`, with
the PNGs in `diagrams/activity/`.

## Two things to do in Word

1. **Update the fields.** The table of contents is a Word field and is marked
   for refresh on open. If Word asks, choose "Yes"; otherwise press `Ctrl+A`
   then `F9` (on a Mac, `Cmd+A` then `F9`).
2. **Check the first page.** The header and footer are suppressed on page 1
   (the title page) by the `titlePg` setting, as the format requires.

## Pandoc

The build looks for Pandoc in `docs/fyp/build/.tools/pandoc-3.14-arm64/bin/pandoc`
first, then on `PATH`. The `.tools` folder is gitignored; download Pandoc from
<https://github.com/jgm/pandoc/releases> and unpack it there, or install it with
Homebrew.

## Template

`make_reference.py` builds `reference.docx` from Pandoc's default template and
patches it to the FYP formatting rules (A4 and margins, Times New Roman, 1.5
spacing, heading sizes, a bordered table style, header and footer, page number
field). Delete `reference.docx` and re-run the build after changing it.

## Figure PNGs

Pandoc embeds SVG only when `rsvg-convert` is installed, which it is not on this
machine, so `prefer_png()` swaps a `.svg` reference for the `.png` beside it.
The result figures were converted with:

```bash
cd docs/results/figures
sips -s format png fig2-post-test-box.svg --out fig2-post-test-box.png
sips -z 840 1120 fig2-post-test-box.png
```

Repeat for `fig3-sensitivity-recall` and `fig4-sensitivity-mastered` at their
own aspect ratios (760 x 440, so 880 x 1520).
