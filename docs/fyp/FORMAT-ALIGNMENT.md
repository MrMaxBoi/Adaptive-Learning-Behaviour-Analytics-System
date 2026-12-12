# Final Document: Format Rules and Structure

Source: the SEM 2 MATERIALS pack. Where its files disagree, this file follows the **FYP Documentation Guidelines (SOC & SOT, V1 August 2023)** in `3.0_TEMPLATES_FOR_FINAL_DOCUMENTATION`. It is the newest file in the pack, the IR already follows it, and the four high-scoring past documents use its six-chapter structure. The older project handbook (2019) and the session 1-2 slides describe a ten- or eleven-chapter structure; they are used below only where they add requirements the guideline does not contradict.

---

## 1. Formatting rules

| Rule | Value | Source |
|---|---|---|
| Length | 18,000-20,000 words, excluding appendices | Final Document Standards |
| Page limit | 150-200 pages including log sheets and appendices | Handbook 4.2; slides allow up to 200 |
| Font | Times New Roman 12 | Final Document Standards |
| Line spacing | 1.5 | Final Document Standards |
| Paper and margins | A4; left margin 40-50 mm, other margins 15-20 mm | Final Document Standards |
| Numbering | Chapters, headings and pages numbered sequentially | Final Document Standards |
| Header | Your name (left), TP number (right) | HEADER-AND-FOOTER.txt |
| Footer | Page number (left), "Asia Pacific University of Technology & Innovation" (right) | HEADER-AND-FOOTER.txt |
| Voice | No "I"; write "the developer" | Slides, Writing Prose |
| Referencing | APA, consistent with the IR | Guideline (the 2019 handbook says Harvard; the IR and the guideline use APA) |
| Sources | Journals, articles and books; websites discouraged | Guideline, References |
| Appendices | Only marked if referenced from the main text | Slides, Volumes |

---

## 2. Required structure, mapped to the project files

Status: **Done** = drafted in `docs/fyp/`; **To do** = not started; **From IR** = carry over from the IR and update.

### Front matter

| Item | Requirement | Status |
|---|---|---|
| Cover page | Template in `6.0_COVER_PAGE`: title, full name, TP number, degree statement, supervisor and second marker, month and year | To do |
| Declaration of Thesis Confidentiality | `5.0_LIBRARY_FORMS/Confidentiality Document.docx` | To do (sign) |
| Library cataloguing form | `5.0_LIBRARY_FORMS/Library Cataloguing details.docx` | To do |
| Acknowledgement | One page | To do |
| Abstract | One paragraph, at most 200 words: purpose, problem, methods, results, significance, **the SDG it maps to**, at most 6 keywords | To do (write last). SDG: **Goal 4, Quality Education** |
| Table of contents, list of figures, list of tables | Generated in Word | To do |

### Chapter 1: Introduction (from IR, update)

1.1 Introduction · 1.2 Problem background · 1.3 Project aim (one sentence) · 1.4 Objectives · 1.5 Scope (what will and will not be done; constraints) · 1.6 Potential benefits (tangible and intangible) and target users · 1.7 Overview of the report · 1.8 Project plan.

Updates needed: the scope must record the System Administrator as command-line only, the excluded admin interface, and the features added since the IR; 1.7 changes from "overview of the IR" to an overview of the final report.

### Chapter 2: Literature review (from IR, extend)

2.1 Domain research · 2.2 Similar systems (at least 3, with strengths and weaknesses) · 2.3 Technical research (hardware and software, justified).

The handbook requires an **enhanced literature review related to what was implemented** in Phase II. Add sources for the half-life recall model, SM-2 and its variants, BKT parameters, and explanation of recommendations. Update 2.3 to the stack actually used (Clerk instead of local passwords, MongoDB Atlas, Railway).

### Chapter 3: Methodology (from IR)

3.1 System development methodology · 3.2 Data gathering design (survey minimum 30, interview minimum 3; the IR survey has n = 30) · 3.3 Analysis and the final list of requirements.

### Chapter 4: Design and implementation

| Section | Guideline requirement | Project file | Status |
|---|---|---|---|
| 4.1 Introduction | | | To do |
| 4.2 Design | Use case diagram, use case specifications, class diagram, activity diagrams, sequence diagrams | `ch4/use-case-*.md`, `ch4/activity/`, `ch4/sequence/`, `ch4/design/` | Done |
| 4.2 (extra) | Architecture and engine design are allowed under "others" | `ch4/design-notes.md`, `ch4/engine-design.md` | Done |
| 4.3.1 ERD | | `ch4/design/erd.puml` | Done |
| 4.3.2 Database schema | Sample format: Name of attribute, Description, Data type, Size, PK/FK/NULL/NOT NULL | `ch4/design-notes.md` | Done; reorder columns to the sample format |
| 4.4 Interface design | Menu and screen design, navigation | `ch4/wireframes/`, `ch4/wireframes.md` | Done |
| 4.5.1 Introduction | Discuss the types of testing used, half to one page | | To do |
| 4.5.1.1 Unit testing | One table per program: TCNO, inputs, Expected, Actual (blank), Result (blank) | | **Next** |
| 4.5.1.2 UAT preparation | The five-criteria form | `uat-pack.md` Part B | Done |
| 4.6 Execution | Screenshots of each page, each with a 4-5 line description; sample code per program with a description; how the technology, APIs and tools were used | | To do. The past documents' "challenging functions" belong here as the sample code |
| 4.7 Summary | | | To do |

### Chapter 5: Result and discussion

| Section | Requirement | Status |
|---|---|---|
| 5.0 Introduction | Half a page, 2-3 paragraphs | To do |
| 5.1 Unit testing | The 4.5 tables with Actual and Result filled in. The guideline's example keeps failed cases and their re-tests (TC1 Failed, TC11 Successful), so record real failures and fixes | To do |
| 5.2 User acceptance testing | One filled form per tester, minimum 3 testers | Blank tables ready in `uat-pack.md` Part C |
| 5.3 Adaptive vs static evaluation (extra) | Experiments are part of this chapter ("results achieved through coding, experiments and testing") | Results exist in `docs/results/`; write-up to do |
| 5.4 Non-functional results (extra) | | To do |
| 5.5 Summary | Half to one page | To do |

### Chapter 6: Conclusion

| Section | Requirement | Status |
|---|---|---|
| 6.1 Critical evaluation | Achievement of the project, its contribution to the community or industry, and its strengths; 1-1.5 pages | To do |
| 6.2 Limitation | Half to one page | To do |
| 6.3 Recommendation | Half to one page | To do |

Also required by the handbook and slides, and best placed in 6.1: **sustainable development** (SDG 4), **project management**, **professionalism and ethical considerations**, the main computational challenge, what the developer would do differently, and the skills gained.

### References

APA 7, alphabetical, every entry cited in the text and every citation listed.

### Appendices (in this order)

| Appendix | Content | Status |
|---|---|---|
| A | PPF, title registration proposal | From IR |
| B | Ethics forms: the IR Fast-Track form, plus the signed **Ethics Disclaimer** form for the UAT (no new approval needed) | Disclaimer form to sign |
| C | Log sheets, 6 in total (3 from the IR semester plus 3 this semester) | 3 from IR; 3 to do |
| D | Poster: A3, full colour | You |
| E | Gantt chart | From IR; extend to cover semester 2 |
| F | Sample code implementation | To do |
| G | Respondent demographic profile (participant, gender, age, occupation; pseudonyms) | IR survey; add P1-P5 from `uat-pack.md` C.1 |

The 2019 handbook also lists the first 2 pages of the Turnitin report, the PSF, and the Project Investigations Feedback and Learning Contract form. Ask the supervisor whether these are still required.

---

## 3. Submission and presentation

| Item | Requirement |
|---|---|
| Moodle | Final document as PDF, complete source code, and a **5-7 minute video** of the system |
| File names | `<MR/MS>_CHAN_HAO_HEAN_TP080141_APU3F2605SE_SE_FYP_DOC`, `..._FYP_SOURCE_CODE`, `..._FYP_VIDEO` |
| Soft-bound copy | With 2 CDs ("FYP Department copy", "Library copy"), each holding FINAL DOCUMENT, FINAL SYSTEM, FYP IN VIDEO FORM, FYP POSTER, TURNITIN REPORT, LIBRARY FORMS |
| Hard-bound copy | Dark blue cover; spine shows the title, full name and TP number |
| Provisional FYP result sheet | 2 printed copies, filled in by you, attached to the soft-bound copy |
| Poster day | Week 13; A3 colour; APU logo, title, name, TP number, programme, supervisor and second marker; introduction, objectives, problem, methodology, feature screenshots, conclusion |
| Final presentation | 60 minutes: 5 setup, 20 slides (15-20 slides, at most 5 words per line and 5 lines), 25 demonstration, 10 questions on the documentation |

---

## 4. Points that need a decision

1. **Objective count.** The guideline asks for three to four measurable objectives; the IR has six (1.4.1-1.4.6). The IR was approved with six, so keep them unless the supervisor asks otherwise, and mention it at the next meeting.
2. **Page limit versus the past documents.** The limit is 150-200 pages including appendices, but the four high-scoring past documents ran 230-486 pages. Chapter 4 as drafted (26 specifications, 21 activity and 21 sequence diagrams, 26 wireframes, 8 flowcharts, 9 schema tables) is already about 130 pages. Ask the supervisor which limit is enforced. If 200 is strict, move the sequence diagrams for the simple read-only pages (UC12-UC18) and the schema tables into an appendix and reference them.
3. **TP number in the IR header.** The IR header reads "TP0800141"; the student number is TP080141. Fix the header in the final document.
4. **Referencing style.** The 2019 handbook and slides say Harvard; the 2023 guideline and the IR use APA. Stay with APA unless told otherwise.
