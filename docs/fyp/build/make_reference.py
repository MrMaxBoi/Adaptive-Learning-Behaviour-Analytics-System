#!/usr/bin/env python3
"""Build the Word reference document used by build.py.

Pandoc takes page size, margins, headers, footers and named styles from a
reference .docx.  This script starts from Pandoc's default reference document
and patches it to the FYP Documentation Guidelines (SOC & SOT, V1 August 2023):

  * A4, left margin 40 mm, the other margins 20 mm
  * Times New Roman 12 pt, 1.5 line spacing
  * heading sizes in Times New Roman, black
  * a header with the name (left) and TP number (right)
  * a footer with the page number (left) and the university (right)

Run:  python3 docs/fyp/build/make_reference.py
"""

from __future__ import annotations

import re
import subprocess
import zipfile
from pathlib import Path

BUILD = Path(__file__).resolve().parent
PANDOC = BUILD / ".tools" / "pandoc-3.14-arm64" / "bin" / "pandoc"
REF = BUILD / "reference.docx"

W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"

NAME = "Chan Hao Hean"
TP = "TP080141"
UNIVERSITY = "Asia Pacific University of Technology &amp; Innovation"

# A4 in twentieths of a point; 1 mm = 56.6929 twips.
PAGE_W, PAGE_H = 11906, 16838
MARGIN_LEFT = 2268  # 40 mm
MARGIN_OTHER = 1134  # 20 mm
TEXT_WIDTH = PAGE_W - MARGIN_LEFT - MARGIN_OTHER


def rfonts() -> str:
    return (
        '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" '
        'w:eastAsia="Times New Roman" w:cs="Times New Roman" />'
    )


def patch_styles(xml: str) -> str:
    # Every theme font becomes Times New Roman, so headings and body agree.
    xml = re.sub(r"<w:rFonts\b[^>]*/>", rfonts(), xml)

    # Headings were theme blue; the document is black and white.
    xml = re.sub(
        r'<w:color w:val="0F4761"[^>]*/>', '<w:color w:val="000000" />', xml
    )

    # Normal: 12 pt, 1.5 spacing, small space after each paragraph.
    normal = (
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">'
        '<w:name w:val="Normal" /><w:qFormat />'
        '<w:pPr><w:spacing w:before="0" w:after="120" w:line="360" '
        'w:lineRule="auto" /></w:pPr>'
        f"<w:rPr>{rfonts()}<w:sz w:val=\"24\" /><w:szCs w:val=\"24\" /></w:rPr>"
        "</w:style>"
    )
    xml = re.sub(
        r'<w:style w:type="paragraph" w:default="1" w:styleId="Normal">.*?</w:style>',
        normal,
        xml,
        flags=re.S,
    )

    # Body text keeps Normal's spacing; a little air before a new block.
    xml = re.sub(
        r'(<w:style [^>]*w:styleId="BodyText">.*?)<w:pPr>.*?</w:pPr>',
        r'\1<w:pPr><w:spacing w:before="0" w:after="160" /></w:pPr>',
        xml,
        flags=re.S,
    )

    # Heading sizes: chapter 16 pt, section 14 pt, subsection 12 pt bold.
    for style_id, size in (("Heading1", 32), ("Heading2", 28), ("Heading3", 24)):
        m = re.search(
            r'<w:style [^>]*w:styleId="%s">.*?</w:style>' % style_id, xml, re.S
        )
        if not m:
            continue
        block = m.group(0)
        block = re.sub(r'<w:sz w:val="\d+" />', f'<w:sz w:val="{size}" />', block)
        block = re.sub(
            r'<w:szCs w:val="\d+" />', f'<w:szCs w:val="{size}" />', block
        )
        if "<w:b />" not in block:
            block = block.replace("</w:rPr>", "<w:b /></w:rPr>", 1)
        xml = xml.replace(m.group(0), block)

    # Captions: 10 pt italic, centred, no first-line indent.
    caption = (
        '<w:style w:type="paragraph" w:styleId="Caption">'
        '<w:name w:val="caption" /><w:basedOn w:val="Normal" />'
        '<w:next w:val="BodyText" />'
        '<w:pPr><w:spacing w:before="60" w:after="240" /><w:jc w:val="center" />'
        '</w:pPr><w:rPr><w:i /><w:sz w:val="20" /><w:szCs w:val="20" /></w:rPr>'
        "</w:style>"
    )
    xml = re.sub(
        r'<w:style [^>]*w:styleId="Caption">.*?</w:style>', caption, xml, flags=re.S
    )

    # Tables: a full grid, so a printed table reads as a table.
    borders = (
        "<w:tblBorders>"
        '<w:top w:val="single" w:sz="4" w:space="0" w:color="000000" />'
        '<w:left w:val="single" w:sz="4" w:space="0" w:color="000000" />'
        '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000" />'
        '<w:right w:val="single" w:sz="4" w:space="0" w:color="000000" />'
        '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000" />'
        '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000" />'
        "</w:tblBorders>"
    )
    m = re.search(r'<w:style w:type="table"[^>]*w:styleId="Table">.*?</w:style>', xml, re.S)
    if m and "<w:tblBorders>" not in m.group(0):
        block = m.group(0).replace("<w:tblCellMar>", borders + "<w:tblCellMar>", 1)
        xml = xml.replace(m.group(0), block)

    # Code blocks: monospaced and small enough not to overflow the margin.
    source_code = (
        '<w:style w:type="paragraph" w:customStyle="1" w:styleId="SourceCode">'
        '<w:name w:val="Source Code" /><w:basedOn w:val="Normal" />'
        '<w:pPr><w:spacing w:before="120" w:after="120" w:line="240" '
        'w:lineRule="auto" /></w:pPr>'
        '<w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" '
        'w:cs="Courier New" /><w:sz w:val="17" /><w:szCs w:val="17" /></w:rPr>'
        "</w:style>"
    )
    if 'w:styleId="SourceCode"' not in xml:
        xml = xml.replace("</w:styles>", source_code + "</w:styles>")

    header_footer = (
        '<w:style w:type="paragraph" w:styleId="Header">'
        '<w:name w:val="header" /><w:basedOn w:val="Normal" />'
        '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto" />'
        '<w:tabs><w:tab w:val="right" w:pos="%d" /></w:tabs></w:pPr>'
        '<w:rPr><w:sz w:val="18" /><w:szCs w:val="18" /></w:rPr></w:style>'
        '<w:style w:type="paragraph" w:styleId="Footer">'
        '<w:name w:val="footer" /><w:basedOn w:val="Normal" />'
        '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto" />'
        '<w:tabs><w:tab w:val="right" w:pos="%d" /></w:tabs></w:pPr>'
        '<w:rPr><w:sz w:val="18" /><w:szCs w:val="18" /></w:rPr></w:style>'
    ) % (TEXT_WIDTH, TEXT_WIDTH)
    for sid in ("Header", "Footer"):
        if f'w:styleId="{sid}"' not in xml:
            xml = xml.replace("</w:styles>", header_footer + "</w:styles>")
            break

    return xml


def header_xml() -> str:
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<w:hdr xmlns:w="{W_NS}" xmlns:r="{R_NS}">'
        '<w:p><w:pPr><w:pStyle w:val="Header" /></w:pPr>'
        f'<w:r><w:t xml:space="preserve">{NAME}</w:t></w:r>'
        "<w:r><w:tab /></w:r>"
        f"<w:r><w:t>{TP}</w:t></w:r>"
        "</w:p></w:hdr>"
    )


def footer_xml() -> str:
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<w:ftr xmlns:w="{W_NS}" xmlns:r="{R_NS}">'
        '<w:p><w:pPr><w:pStyle w:val="Footer" /></w:pPr>'
        '<w:r><w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r>'
        "</w:fldSimple></w:r>"
        "<w:r><w:tab /></w:r>"
        f"<w:r><w:t>{UNIVERSITY}</w:t></w:r>"
        "</w:p></w:ftr>"
    )


def patch_document(xml: str) -> str:
    sect = (
        "<w:sectPr>"
        '<w:headerReference w:type="default" r:id="rIdHeader1" />'
        '<w:footerReference w:type="default" r:id="rIdFooter1" />'
        f'<w:pgSz w:w="{PAGE_W}" w:h="{PAGE_H}" />'
        f'<w:pgMar w:top="{MARGIN_OTHER}" w:right="{MARGIN_OTHER}" '
        f'w:bottom="{MARGIN_OTHER}" w:left="{MARGIN_LEFT}" w:header="567" '
        f'w:footer="567" w:gutter="0" />'
        "<w:titlePg />"
        '<w:cols w:space="708" />'
        '<w:docGrid w:linePitch="360" />'
        "</w:sectPr>"
    )
    if re.search(r"<w:sectPr\b.*?</w:sectPr>", xml, re.S):
        xml = re.sub(r"<w:sectPr\b.*?</w:sectPr>", sect, xml, flags=re.S)
    else:
        xml = xml.replace("</w:body>", sect + "</w:body>")
    return xml


def patch_rels(xml: str) -> str:
    add = (
        f'<Relationship Id="rIdHeader1" Type="{R_NS}/header" '
        'Target="header1.xml" />'
        f'<Relationship Id="rIdFooter1" Type="{R_NS}/footer" '
        'Target="footer1.xml" />'
    )
    return xml.replace("</Relationships>", add + "</Relationships>")


def patch_content_types(xml: str) -> str:
    add = (
        '<Override PartName="/word/header1.xml" ContentType="application/'
        'vnd.openxmlformats-officedocument.wordprocessingml.header+xml" />'
        '<Override PartName="/word/footer1.xml" ContentType="application/'
        'vnd.openxmlformats-officedocument.wordprocessingml.footer+xml" />'
    )
    return xml.replace("</Types>", add + "</Types>")


def main() -> None:
    if not PANDOC.exists():
        raise SystemExit(f"pandoc not found at {PANDOC}")
    subprocess.run(
        [str(PANDOC), "--print-default-data-file", "reference.docx"],
        check=True,
        stdout=REF.open("wb"),
    )

    with zipfile.ZipFile(REF) as z:
        parts = {name: z.read(name) for name in z.namelist()}
    order = list(parts)

    parts["word/styles.xml"] = patch_styles(
        parts["word/styles.xml"].decode("utf-8")
    ).encode("utf-8")
    parts["word/document.xml"] = patch_document(
        parts["word/document.xml"].decode("utf-8")
    ).encode("utf-8")
    parts["word/_rels/document.xml.rels"] = patch_rels(
        parts["word/_rels/document.xml.rels"].decode("utf-8")
    ).encode("utf-8")
    parts["[Content_Types].xml"] = patch_content_types(
        parts["[Content_Types].xml"].decode("utf-8")
    ).encode("utf-8")
    parts["word/header1.xml"] = header_xml().encode("utf-8")
    parts["word/footer1.xml"] = footer_xml().encode("utf-8")
    order += ["word/header1.xml", "word/footer1.xml"]

    with zipfile.ZipFile(REF, "w", zipfile.ZIP_DEFLATED) as z:
        for name in order:
            z.writestr(name, parts[name])

    print(f"wrote {REF}")


if __name__ == "__main__":
    main()
