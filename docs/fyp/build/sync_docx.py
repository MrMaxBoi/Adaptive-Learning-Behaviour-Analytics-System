#!/usr/bin/env python3
"""Make the merged FYP Word document's numbering and lists consistent.

Usage:
    python3 docs/fyp/build/sync_docx.py INPUT.docx OUTPUT.docx

What it does:
  * Removes the draft title page, the "Document status" page and the duplicate
    abstract that were pasted between Chapter 3 and Chapter 4.
  * Replaces the old IR abstract with the final project abstract.
  * Fixes the TP number in every header.
  * Gives "List of Figures" the Heading 1 style so it appears in the TOC.
  * Converts every Chapter 4-6 figure and table caption into a real Word
    caption (Caption style + SEQ Figure / SEQ Table field), continuing the
    IR's numbering: figures 44-143, tables 20-64. "Table 4.x" and
    "Table E.N" placeholders are resolved as part of this.
  * Renumbers the few in-text cross-references to the new numbers.
  * Marks fields for update so Word rebuilds the TOC, List of Figures and
    List of Tables when the file is opened (or on Ctrl+A then F9).
"""

from __future__ import annotations

import copy
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
XML = "{http://www.w3.org/XML/1998/namespace}"


def register_namespaces(xml_bytes: bytes) -> None:
    seen = set()
    for _, (prefix, uri) in ET.iterparse(
        __import__("io").BytesIO(xml_bytes), events=("start-ns",)
    ):
        if prefix in seen:
            continue
        seen.add(prefix)
        try:
            ET.register_namespace(prefix, uri)
        except ValueError:
            pass


def text_of(el) -> str:
    return "".join(t.text or "" for t in el.iter(W + "t"))


def pstyle(p):
    pPr = p.find(W + "pPr")
    if pPr is None:
        return ""
    ps = pPr.find(W + "pStyle")
    return ps.get(W + "val", "") if ps is not None else ""


def make_run(text: str, *, bold=False):
    r = ET.Element(W + "r")
    rPr = ET.SubElement(r, W + "rPr")
    sz = ET.SubElement(rPr, W + "sz")
    sz.set(W + "val", "24")
    if bold:
        ET.SubElement(rPr, W + "b")
    t = ET.SubElement(r, W + "t")
    t.set(XML + "space", "preserve")
    t.text = text
    return r


def field_runs(instr: str, cached: str, *, bold=False):
    runs = []
    r = ET.Element(W + "r")
    rPr = ET.SubElement(r, W + "rPr")
    ET.SubElement(rPr, W + "sz").set(W + "val", "24")
    if bold:
        ET.SubElement(rPr, W + "b")
    ET.SubElement(r, W + "fldChar").set(W + "fldCharType", "begin")
    runs.append(r)

    r = ET.Element(W + "r")
    rPr = ET.SubElement(r, W + "rPr")
    ET.SubElement(rPr, W + "sz").set(W + "val", "24")
    if bold:
        ET.SubElement(rPr, W + "b")
    it = ET.SubElement(r, W + "instrText")
    it.set(XML + "space", "preserve")
    it.text = f" {instr} "
    runs.append(r)

    r = ET.Element(W + "r")
    rPr = ET.SubElement(r, W + "rPr")
    ET.SubElement(rPr, W + "sz").set(W + "val", "24")
    if bold:
        ET.SubElement(rPr, W + "b")
    ET.SubElement(r, W + "fldChar").set(W + "fldCharType", "separate")
    runs.append(r)

    runs.append(make_run(cached, bold=bold))

    r = ET.Element(W + "r")
    rPr = ET.SubElement(r, W + "rPr")
    ET.SubElement(rPr, W + "sz").set(W + "val", "24")
    if bold:
        ET.SubElement(rPr, W + "b")
    ET.SubElement(r, W + "fldChar").set(W + "fldCharType", "end")
    runs.append(r)
    return runs


def rewrite_caption(p, label: str, number: int, title: str) -> None:
    """Turn paragraph p into: <Label> <SEQ field> — <title> in Caption style."""
    pPr = p.find(W + "pPr")
    if pPr is None:
        pPr = ET.Element(W + "pPr")
        p.insert(0, pPr)
    ps = pPr.find(W + "pStyle")
    if ps is None:
        ps = ET.SubElement(pPr, W + "pStyle")
    ps.set(W + "val", "Caption")
    for child in list(p):
        if child is not pPr:
            p.remove(child)
    p.append(make_run(label + " "))
    for r in field_runs(f"SEQ {label} \\* ARABIC", str(number)):
        p.append(r)
    p.append(make_run(" — " + title))


def strip_style_to_heading1(p) -> None:
    pPr = p.find(W + "pPr")
    if pPr is None:
        pPr = ET.Element(W + "pPr")
        p.insert(0, pPr)
    ps = pPr.find(W + "pStyle")
    if ps is None:
        ps = ET.SubElement(pPr, W + "pStyle")
    ps.set(W + "val", "Heading1")


def replace_in_paragraph(p, replacements: dict[str, str]) -> int:
    """Replace whole tokens inside w:t text nodes. Returns replacement count."""
    if not replacements:
        return 0
    # Longest labels first so "Table 5.10" is not clipped by "Table 5.1".
    labels = sorted(replacements, key=len, reverse=True)
    pattern = re.compile(
        r"(?<![A-Za-z0-9])(?:" + "|".join(re.escape(x) for x in labels) + r")(?![0-9])"
    )
    n = 0
    for t in p.iter(W + "t"):
        if not t.text:
            continue
        new, count = pattern.subn(lambda m: replacements[m.group(0)], t.text)
        if count:
            t.text = new
            n += count
    return n


def fix_tp_part(data: bytes) -> tuple[bytes, bool]:
    """Replace TP0800141 with TP080141, including a number split across runs."""
    changed = False
    if b"TP0800141" in data:
        data = data.replace(b"TP0800141", b"TP080141")
        changed = True
    if not (b"TP0800" in data and b"141" in data):
        return data, changed
    register_namespaces(data)
    root = ET.fromstring(data)
    for t in root.iter(W + "t"):
        if not t.text:
            continue
        if "TP0800141" in t.text:
            t.text = t.text.replace("TP0800141", "TP080141")
            changed = True
        elif t.text == "TP0800":
            # Next run in this text box holds the final "141".
            t.text = "TP080"
            changed = True
    if changed:
        return ET.tostring(root, encoding="UTF-8", xml_declaration=True), True
    return data, False


def process(document: bytes) -> tuple[bytes, dict]:
    register_namespaces(document)
    root = ET.fromstring(document)
    body = root.find(W + "body")
    children = list(body)
    stats = {}

    # ---------------------------------------------------------- 1. front matter
    # Old IR abstract body replaced by the final abstract (cloned before removing
    # the duplicate block later in the document).
    h_abs = next(
        i for i, el in enumerate(children)
        if el.tag == W + "p" and text_of(el).strip() == "Abstract"
    )
    h_toc = next(
        i for i, el in enumerate(children)
        if el.tag == W + "p" and text_of(el).strip() == "Table of Contents"
    )

    # Find the inserted draft block: paragraph containing the draft stamp.
    draft_stamp = next(
        i for i, el in enumerate(children)
        if el.tag == W + "p" and "DRAFT — assembled from the chapter sources" in text_of(el)
    )
    status_i = next(
        i for i, el in enumerate(children)
        if el.tag == W + "p" and text_of(el).strip() == "Document status"
    )
    # Duplicate Abstract heading just before Chapter 4
    dup_abs = next(
        i for i, el in enumerate(children)
        if i > status_i and el.tag == W + "p" and text_of(el).strip() == "Abstract"
    )
    ch4_i = next(
        i for i, el in enumerate(children)
        if i > dup_abs and el.tag == W + "p" and text_of(el).strip().startswith("Chapter 4 —")
    )

    new_abs_paras = [copy.deepcopy(children[i]) for i in range(dup_abs + 1, ch4_i)
                     if children[i].tag == W + "p" and text_of(children[i]).strip()]

    # Remove old abstract body paragraphs between heading 36 and TOC heading.
    to_remove = [children[i] for i in range(h_abs + 1, h_toc)
                 if children[i].tag == W + "p"]
    for el in to_remove:
        body.remove(el)
    # Insert new abstract paragraphs after the Abstract heading.
    pos = list(body).index(children[h_abs]) + 1
    for j, para in enumerate(new_abs_paras):
        body.insert(pos + j, para)

    # Remove the draft title page, status page and duplicate abstract, keeping
    # the page-break paragraph that sits just before Chapter 4.
    children2 = list(body)
    # Re-find indices after the insertion above (they shifted by the net delta).
    draft_stamp2 = next(
        i for i, el in enumerate(children2)
        if el.tag == W + "p" and "DRAFT — assembled from the chapter sources" in text_of(el)
    )
    ch4_2 = next(
        i for i, el in enumerate(children2)
        if el.tag == W + "p" and text_of(el).strip().startswith("Chapter 4 —")
    )
    # Find the last page-break paragraph before Chapter 4 and keep it.
    keep_break = None
    for i in range(ch4_2 - 1, draft_stamp2 - 1, -1):
        el = children2[i]
        if el.tag == W + "p" and el.find(".//" + W + "br") is not None and not text_of(el).strip():
            keep_break = i
            break
    start_remove = draft_stamp2
    # Include the draft title page paragraphs above the stamp (they start at the
    # first paragraph whose text is the long project title).
    for i in range(draft_stamp2 - 1, 0, -1):
        el = children2[i]
        if el.tag == W + "p" and text_of(el).strip().startswith(
            "Adaptive Learning Behaviour Analytics System for Adaptive Education"
        ):
            start_remove = i
            break
    stop_remove = keep_break if keep_break is not None else ch4_2
    for i in range(start_remove, stop_remove):
        body.remove(children2[i])
    stats["removed_block_elements"] = stop_remove - start_remove

    # ------------------------------------------------------ 2. List of Figures heading
    for el in body:
        if el.tag == W + "p" and text_of(el).strip() == "List of Figures":
            strip_style_to_heading1(el)

    # ------------------------------------------------------ 3. captions
    # Count existing SEQ fields so new numbers continue the IR sequence.
    fig_num = sum(1 for p in body.iter(W + "p")
                  if any("SEQ Figure" in (it.text or "") for it in p.iter(W + "instrText")))
    tbl_num = sum(1 for p in body.iter(W + "p")
                  if any("SEQ Table" in (it.text or "") for it in p.iter(W + "instrText")))

    FIG_RE = re.compile(r"^Figure\s+(\d+(?:\.\d+)+)\s+[—–-]\s+(.*\S)\s*\.?$")
    TBL_RE = re.compile(r"^Table\s+(4\.x|E\.\d+|\d+\.\d+)\s*(?:—|–|:|-)\s*(.*\S)\s*$")

    fig_map: dict[str, str] = {}
    tbl_map: dict[str, str] = {}
    caption_paras = set()
    converted_figs = converted_tbls = 0

    for p in list(body):
        if p.tag != W + "p":
            continue
        style = pstyle(p)
        txt = text_of(p).strip()
        if not txt:
            continue
        m = FIG_RE.match(txt)
        if style == "ImageCaption" and m:
            label, title = m.group(1), m.group(2)
            fig_num += 1
            fig_map[f"Figure {label}"] = f"Figure {fig_num}"
            rewrite_caption(p, "Figure", fig_num, title)
            caption_paras.add(p)
            converted_figs += 1
            continue
        m = TBL_RE.match(txt)
        if style in ("FirstParagraph", "BodyText") and m:
            label, title = m.group(1), m.group(2)
            tbl_num += 1
            if label != "4.x":
                tbl_map[f"Table {label}"] = f"Table {tbl_num}"
            rewrite_caption(p, "Table", tbl_num, title)
            caption_paras.add(p)
            converted_tbls += 1

    stats["new_figures"] = converted_figs
    stats["new_tables"] = converted_tbls
    stats["last_figure"] = fig_num
    stats["last_table"] = tbl_num

    # ------------------------------------------------------ 4. in-text references
    replacements = {**fig_map, **tbl_map}
    replaced = 0
    for p in body.iter(W + "p"):
        if p in caption_paras:
            continue
        replaced += replace_in_paragraph(p, replacements)
    stats["in_text_replacements"] = replaced

    return ET.tostring(root, encoding="UTF-8", xml_declaration=True), stats


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    if not src.exists():
        sys.exit(f"not found: {src}")

    with zipfile.ZipFile(src) as z:
        parts = {n: z.read(n) for n in z.namelist()}
        order = list(parts)

    document, stats = process(parts["word/document.xml"])
    parts["word/document.xml"] = document

    # Fix the TP number in headers/footers (and anywhere else in the package).
    fixed = 0
    for name in list(parts):
        if name.endswith(".xml") and (
            "header" in name or "footer" in name or b"TP0800" in parts[name]
        ):
            new_data, did = fix_tp_part(parts[name])
            if did:
                parts[name] = new_data
                fixed += 1
    stats["parts_with_tp_fix"] = fixed

    # Ask Word to refresh the TOC and lists on open.
    settings = parts["word/settings.xml"].decode("utf-8")
    if "updateFields" not in settings:
        settings = settings.replace(
            "</w:settings>", '<w:updateFields w:val="true" /></w:settings>'
        )
        parts["word/settings.xml"] = settings.encode("utf-8")

    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as z:
        for name in order:
            z.writestr(name, parts[name])

    print(f"wrote {dst} ({dst.stat().st_size // 1024} KB)")
    for k, v in stats.items():
        print(f"  {k}: {v}")

    # Report any leftover placeholders / old-style labels.
    root = ET.fromstring(document)
    texts = [t.text or "" for t in root.iter(W + "t")]
    joined = "\n".join(texts)
    for needle in ("Table 4.x", "Table E.", "4.x"):
        if needle in joined:
            print(f"  WARNING: leftover {needle!r}")


if __name__ == "__main__":
    main()
