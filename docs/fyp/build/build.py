#!/usr/bin/env python3
"""Assemble the FYP Markdown sources into one draft .docx.

Run from anywhere:  python3 docs/fyp/build/build.py

The build is deliberately explicit about what is present and what is not.
Sections that are still to be written are represented by a short placeholder,
so the draft has the right structure without pretending to be complete.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

BUILD = Path(__file__).resolve().parent
FYP = BUILD.parent
PROJECT = FYP.parent.parent
CH4 = FYP / "ch4"
CH5 = FYP / "ch5"
CH6 = FYP / "ch6"
RESULTS = PROJECT / "docs" / "results"
REFERENCE = BUILD / "reference.docx"
OUT = BUILD / "FYP-DRAFT.docx"
ASSEMBLED = BUILD / "assembled.md"

PANDOC_CANDIDATES = [
    BUILD / ".tools" / "pandoc-3.14-arm64" / "bin" / "pandoc",
    Path(shutil.which("pandoc") or ""),
]

TOC = """::: {custom-style="TOCHeading"}
Table of Contents
:::

```{=openxml}
<w:p><w:r><w:fldChar w:fldCharType="begin" w:dirty="true" /><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText><w:fldChar w:fldCharType="separate" /><w:t>Right-click and choose Update Field to build the table of contents.</w:t><w:fldChar w:fldCharType="end" /></w:r></w:p>
```
"""

PAGE_BREAK = "```{=openxml}\n<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>\n```\n"


def table_captions(text: str) -> str:
    """Schema tables are titled with a heading; a caption reads better."""
    return re.sub(
        r"^#{1,6}\s+(Table 4\.x:[^\n]*)$", r"**\1**", text, flags=re.M
    )


def figure_paragraphs(text: str) -> str:
    """Turn the bold 'Figure 4.6.N — Title.' paragraphs into real figures.

    Each lead paragraph is followed by the 4-5 line description. The image
    goes above the description with the lead as its caption, which is the
    order the guideline expects.
    """

    def repl(m: re.Match[str]) -> str:
        number, title, rest = int(m.group(2)), m.group(3), m.group(4)
        files = sorted((CH4 / "screenshots").glob(f"{number:02d}-*.png"))
        if not files:
            return m.group(0)
        size = "height=14cm" if number == 26 else "width=14.5cm"
        return (
            f"![Figure 4.6.{number} — {title}.]({files[0]}){{{size}}}\n\n{rest}"
        )

    return re.sub(
        r"^\*\*Figure (4\.6\.(\d+)) — ([^*]+)\.\*\* (.*)$",
        repl,
        text,
        flags=re.M,
    )


def ensure_reference() -> None:
    if not REFERENCE.exists():
        subprocess.run([sys.executable, str(BUILD / "make_reference.py")], check=True)


def finalize(path: Path) -> None:
    """Mark the table of contents for refresh when Word opens the file."""
    with zipfile.ZipFile(path) as z:
        parts = {name: z.read(name) for name in z.namelist()}
        order = list(parts)
    settings = parts["word/settings.xml"].decode("utf-8")
    if "updateFields" not in settings:
        settings = settings.replace(
            "</w:settings>", '<w:updateFields w:val="true" /></w:settings>'
        )
        parts["word/settings.xml"] = settings.encode("utf-8")
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name in order:
            z.writestr(name, parts[name])


def pandoc() -> Path:
    for p in PANDOC_CANDIDATES:
        if p and p.exists():
            return p
    sys.exit(
        "pandoc not found. Put the binary under docs/fyp/build/.tools/ "
        "or install it and re-run."
    )


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def absolutise_images(text: str) -> str:
    """Pandoc resolves images from the assembled file, which lives in build/.

    Rewrite the two relative forms used by the sources to absolute paths.
    """
    text = re.sub(r"\]\((screenshots/[^)]+)\)", lambda m: f"]({CH4 / m.group(1)})", text)
    text = re.sub(
        r"\]\((\.\./\.\./results/[^)]+)\)",
        lambda m: f"]({PROJECT / 'docs' / m.group(1).replace('../../', '')})",
        text,
    )
    return text


def prefer_png(text: str) -> str:
    """Use the PNG beside an SVG for Word.

    The docx writer can only embed SVG by calling rsvg-convert, which is not
    installed here; the PNG renders identically at the sizes used.
    """

    def repl(m: re.Match[str]) -> str:
        png = Path(m.group(1) + ".png")
        return f"]({png})" if png.exists() else m.group(0)

    return re.sub(r"\]\(([^)]+)\.svg\)", repl, text)


def section(path: Path, start: str | None = None, end: str | None = None) -> str:
    """Return a slice of a file between two heading lines."""
    text = read(path)
    if start is not None:
        i = text.find(start)
        if i < 0:
            sys.exit(f"heading not found in {path.name}: {start}")
        text = text[i:]
    if end is not None:
        j = text.find(end)
        if j < 0:
            sys.exit(f"heading not found in {path.name}: {end}")
        text = text[:j]
    return text.strip()


def placeholder(title: str, body: str) -> str:
    return f"## {title}\n\n> **To be assembled.** {body}\n"


def structure(text: str) -> str:
    """Set heading levels from the section numbers.

    The section files number themselves from level 1 (``# 4.6 Execution``),
    and some write a subsection at the same level as its parent section
    (``# 4.2.1`` under ``# 4.2``). Rebuilding the level from the number keeps
    the table of contents consistent: 4.1 and 4.2 are sections, 4.2.1 and
    4.6.1 are subsections. Unnumbered headings nest one level below the
    nearest numbered heading. Lines inside fenced code are left alone.
    """
    out: list[str] = []
    fence = False
    current = 1
    for line in text.splitlines():
        if line.startswith("```"):
            fence = not fence
            out.append(line)
            continue
        if not fence:
            m = re.match(r"^(#{1,6})\s+(\d+(?:\.\d+)+)\s+(.*)$", line)
            if m:
                current = min(len(m.group(2).split(".")), 6)
                out.append("#" * current + " " + m.group(2) + " " + m.group(3))
                continue
            m = re.match(r"^(#{1,6})\s+(.*)$", line)
            if m:
                level = min(current + 1, 6)
                out.append("#" * level + " " + m.group(2))
                continue
        out.append(line)
    return "\n".join(out)


def main() -> None:
    pieces: list[str] = []

    # ---------------------------------------------------------------- title
    pieces.append(
        """::: {custom-style="Title"}
Adaptive Learning Behaviour Analytics System for Adaptive Education Using Knowledge Retention and Performance Modelling
:::

**Chan Hao Hean**

TP080141 · APU3F2605SE

Bachelor of Science (Hons) in Software Engineering

Asia Pacific University of Technology and Innovation

Supervisor: Dr. Eddie Loh Kok Hong

Second marker: Dr. Maythem Kamal Abbas Al-Adilei

2026

**DRAFT — assembled from the chapter sources on 14 December 2026. Not for submission.**
"""
    )
    pieces.append(PAGE_BREAK)

    # ------------------------------------------------------------ status note
    pieces.append(
        """# Document status

This file is assembled from the Markdown sources in `docs/fyp/` so that the written sections can be reviewed in Word. It is not the final document.

| Part | State in this draft |
|---|---|
| Abstract | Complete |
| Chapter 1 Introduction | Not included — the IR version still needs revising |
| Chapter 2 Literature Review | Not included — the IR version still needs revising |
| Chapter 3 Methodology | Not included — the IR version still needs revising |
| 4.1 Introduction | Complete |
| 4.2.1 Use case list | Complete |
| 4.2.2 Use case specifications | Complete |
| 4.2.3 Activity diagrams | Placeholder — 21 diagrams exist as images; the prose and captions are to be written |
| 4.2.4 Sequence diagrams | Placeholder — 21 diagrams exist as images; the prose and captions are to be written |
| 4.2.5 Architecture | Complete |
| 4.2.6 Class diagram | Complete |
| 4.2.7 Adaptive engine | Complete |
| 4.3 Database design | Complete |
| 4.4 Wireframes | Placeholder — 26 wireframes exist as images; the per-figure descriptions are to be written |
| 4.5 Test case preparation | Complete (170 cases) |
| 4.6 Execution | Complete (28 screenshot figures and three listings) |
| 4.7 Summary | Complete |
| Chapter 5 Results | Complete (5.0-5.5) |
| Chapter 6 Conclusion | Complete (6.1-6.3) |
| Front matter, references, appendices | Not included |
"""
    )
    pieces.append(PAGE_BREAK + TOC + PAGE_BREAK)

    # ---------------------------------------------------------------- abstract
    pieces.append(read(FYP / "abstract.md").replace("# Abstract", "# Abstract", 1))

    # --------------------------------------------------------------- chapter 4
    ch4: list[str] = []
    ch4.append(read(CH4 / "4.1-introduction.md"))

    ch4.append("# 4.2 Design")
    ch4.append(read(CH4 / "use-case-list.md"))
    ch4.append(read(CH4 / "use-case-specifications.md"))

    ch4.append(
        placeholder(
            "4.2.3 Activity Diagrams",
            "The 21 activity diagrams are rendered in `diagrams/activity/` with "
            "PlantUML sources in `ch4/activity/`. Each needs a figure, a caption and "
            "a short paragraph describing the flows it shows.",
        )
    )
    ch4.append(
        placeholder(
            "4.2.4 Sequence Diagrams",
            "The 21 sequence diagrams are rendered in `diagrams/sequence/` with "
            "PlantUML sources in `ch4/sequence/`. Each needs a figure, a caption and "
            "a short paragraph describing the messages it shows.",
        )
    )

    design = read(CH4 / "design-notes.md")
    design = design.replace(
        "## 4.2.1 System Architecture", "## 4.2.5 System Architecture"
    ).replace("## 4.2.4 Class Diagram", "## 4.2.6 Class Diagram")
    arch = section_text(design, "## 4.2.5 System Architecture", "## 4.2.6 Class Diagram")
    klass = section_text(design, "## 4.2.6 Class Diagram", "## 4.3 Database Design")
    database = section_text(design, "## 4.3 Database Design", None)
    ch4.append(arch)
    ch4.append(klass)
    ch4.append(read(CH4 / "engine-design.md"))
    ch4.append(database)

    wire = read(CH4 / "wireframes.md")
    wire = wire.split("# Element inventory (from the code)")[0].strip()
    ch4.append(wire)
    ch4.append(
        placeholder(
            "4.4.1 Wireframe descriptions",
            "The 26 wireframes are rendered in `diagrams/wireframes/`. Each needs a "
            "figure and a short description of the screen, its elements and the design "
            "decision it records. The element inventory in `ch4/wireframes.md` is the "
            "source for those descriptions and should not be printed in the body.",
        )
    )

    ch4.append(read(CH4 / "test-cases.md"))
    ch4.append(figure_paragraphs(read(CH4 / "4.6-execution.md")))
    ch4.append(read(CH4 / "4.7-summary.md"))

    pieces.append(
        PAGE_BREAK
        + "# Chapter 4 — Design and Implementation\n\n"
        + structure(table_captions("\n\n".join(ch4)))
    )

    # --------------------------------------------------------------- chapter 5
    ch5: list[str] = []
    for name in [
        "5.0-introduction.md",
        "5.1-unit-testing.md",
        "5.2-user-acceptance-testing.md",
        "5.3-adaptive-vs-static.md",
        "5.4-non-functional-results.md",
        "5.5-summary.md",
    ]:
        ch5.append(read(CH5 / name))
    pieces.append(
        PAGE_BREAK
        + "# Chapter 5 — Result and Discussion\n\n"
        + structure("\n\n".join(ch5))
    )

    # --------------------------------------------------------------- chapter 6
    ch6: list[str] = []
    for name in [
        "6.1-critical-evaluation.md",
        "6.2-limitations.md",
        "6.3-recommendations.md",
    ]:
        ch6.append(read(CH6 / name))
    pieces.append(
        PAGE_BREAK
        + "# Chapter 6 — Conclusion\n\n"
        + structure("\n\n".join(ch6))
    )

    text = "\n\n".join(pieces)
    text = absolutise_images(text)
    text = prefer_png(text)
    ASSEMBLED.write_text(text, encoding="utf-8")

    ensure_reference()
    subprocess.run(
        [
            str(pandoc()),
            str(ASSEMBLED),
            "-f",
            "markdown+pipe_tables+raw_attribute",
            "-t",
            "docx",
            "--reference-doc",
            str(REFERENCE),
            "-o",
            str(OUT),
        ],
        check=True,
    )
    finalize(OUT)
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB)")
    print(f"source  {ASSEMBLED} ({len(text.split())} words)")


def section_text(text: str, start: str, end: str | None) -> str:
    i = text.find(start)
    if i < 0:
        sys.exit(f"heading not found: {start}")
    if end is None:
        return text[i:].strip()
    j = text.find(end, i)
    if j < 0:
        sys.exit(f"heading not found: {end}")
    return text[i:j].strip()


if __name__ == "__main__":
    main()
