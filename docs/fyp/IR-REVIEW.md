# Review of the submitted IR (TP080141)

Source: `TP080141ChanHaoHean_IR.pdf`, 144 pages, submitted version. The check compares the IR with the system that was built and with the final-document requirements in `FORMAT-ALIGNMENT.md`.

## Overall

The IR is a strong base and does not need to be rewritten. Its problem background, literature review and survey are substantial, the six objectives are still the right ones, and the technical choices it defends (React, TypeScript, Node, Express, MongoDB, OpenRouter) are the ones the system uses. The revision work is therefore of three kinds: correcting errors, removing claims the built system does not support, and adding the parts that changed during implementation.

## Must fix: errors and overclaims

| # | Where | Problem | Change |
|---|---|---|---|
| 1 | Header, every page | Reads `TP0800141`; the correct number is `TP080141` (the cover is right) | Replace throughout; check the header field in Word, not the body text |
| 2 | 2.2 headings | Two sections numbered 2.2.3 (Bunpo and Comparison) and two numbered 2.2.4 (Quizlet and Conclusion) | Renumber: 2.2.3 Bunpo, 2.2.4 Quizlet, 2.2.5 Comparison, 2.2.6 Conclusion |
| 3 | Table 4, "Proposed System" column | Claims Gamification ✓, Language Learning Focus "Customisable", AI-Based Recommendation ✓ | Gamification: **Partial** (streak and daily goal only, no points or badges). Language: **Japanese**. AI: **AI-written insight** (recommendations are rule-based) |
| 4 | 1.6.3 Target Users | Lists Educational Technology Researchers as secondary users with access to anonymised analytics | Remove the role, or describe researchers as served by the anonymised class CSV, not by a login. The system has learner and educator roles only |
| 5 | 1.6.4 Educator functionalities | Promises "monitor knowledge retention trends", "evaluate effectiveness of adaptive recommendations" and "review progress over multiple learning sessions" | Qualify to what exists: class review, one learner at a time, per-topic wrong share, consistency, CSV export. Per-learner trends over sessions are not built |
| 6 | 1.5.1 / 1.6.4 / 2.3.5 | Says the AI provides "recommendations" | The AI writes the daily reading; the recommendations come from the rule-based engine. Keep the IR's own "interpretation layer" wording and apply it consistently |
| 7 | TOC 2.1.5 and Appendix E | "Leaner Modelling" and "Respondence Demographic Profile" | "Learner Modelling"; "Respondent Demographic Profile" |
| 8 | Figure 21 caption | "Bunpo Question Exmaple" | "Example" |

## Must update: what changed during implementation

| # | Where | What to add |
|---|---|---|
| 9 | 1.5.2 Exclusions | Add the **graphical administration interface** as an exclusion. Provisioning is command-line only (seed, demo data, promote educator); the IR does not say this |
| 10 | 1.5.5 Dependencies | Add **Clerk** (authentication), **MongoDB Atlas** (managed database), **Railway** (hosting) and the optional **OpenRouter** key |
| 11 | 2.3.5 Tools | Add Clerk, TanStack Query, Recharts, Vitest and Docker. State that passwords are never handled by the system, which is a change from any in-house authentication the IR may have implied |
| 12 | 2.3.8 Web server | Add the deployment: one Docker image, Express serving both the client and the API, Railway with a health check |
| 13 | 2.3.4 Database | Say **MongoDB Atlas**, not a local MongoDB, and mention the nine collections and the compound unique indexes |
| 14 | 3.1 Methodology | Add a paragraph on evaluation: 170 manual cases, 354 automated tests, a five-person UAT and a paired simulation. The IR describes only the questionnaire |
| 15 | 1.7 Overview | Retitle "Overview of the Report" and describe the six final chapters, not the IR |
| 16 | 1.8 Project plan | Extend the Gantt to cover semester 2 (implementation, testing, evaluation, write-up) |
| 17 | New subsection, end of Chapter 3 or start of Chapter 4 | **"Changes since the IR"**: educator role added; administration moved to the command line; authentication delegated to Clerk; hosting changed to Railway; Memory projection added; evaluation extended with UAT and simulation |

## Chapter 4 of the IR

The IR's "Chapter 4 - Conclusion" is not the final Chapter 4. It summarises the investigation and looks forward. In the final document its content is covered by Chapter 6 (6.1 achievement, 6.2 limitations, 6.3 recommendations), and the new Chapter 4 is design and implementation. The IR conclusion should be **absorbed into 6.1 and deleted as a chapter**; leaving it would give the report two conclusions and a seven-chapter structure.

## References

- Add **Sauro and Lewis (2011)** and **Wozniak (1990)**, both cited in the final Chapter 5 but absent from the IR list.
- Complete the incomplete entries: Chen et al. (2020) is missing the journal; the Express.js entry has no URL; Ebbinghaus (1885) has no publisher.
- Add the implementation sources used in 2.3: Clerk, Railway, MongoDB Atlas, React, TanStack Query, Recharts, Vitest. The guideline discourages websites, so cite the official documentation sparingly and prefer papers where possible.

## Length

The IR is already 144 pages, with Chapters 1-3 taking about 115 of them. The final document adds Chapters 4-6, which are roughly 90 pages with figures, and the appendices. At that rate the report will exceed the 150-200 page limit by a wide margin. Two decisions are needed:

1. **Condense Chapters 1-3** during the revision, mainly 2.1 (the literature review runs to about 30 pages) and 3.3 (the survey analysis repeats chart after chart). A 20-30 per cent reduction is realistic without losing content.
2. **Move detail to the appendices**: the per-page test tables, the simpler sequence diagrams and the schema tables could move to Appendix F, which the guideline permits if the appendix is referenced from the text.

This is the largest planning risk in the document, and it should be settled before the revision starts.

## What is already right

- The aim (1.3) and the six objectives (1.4) match what was built, including 1.4.6's comparison with static learning.
- SDG 4 is already stated in 1.6.2, so the abstract's reference is consistent.
- The IR's own description of the AI as an "interpretation and recommendation layer" that does not replace the engine is exactly what was implemented; the wording only needs to be applied consistently.
- The survey (n = 30) remains valid evidence for the problem, and the final Chapter 3 can keep it.
