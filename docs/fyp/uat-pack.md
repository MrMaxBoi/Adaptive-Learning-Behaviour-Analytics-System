# UAT Pack: instruments, blank result tables, ethics draft

This file has four parts. Fill the blank cells after the sessions; nothing here is data yet.

- **Part A: before you start.** Ethics, accounts, the session script.
- **Part B: 4.5.4 UAT preparation.** The forms testers fill in. This goes into Chapter 4.
- **Part C: 5.2 UAT results.** Blank tables for the answers, plus the summary to write afterwards. This goes into Chapter 5.
- **Part D: ethics amendment draft.** Text for your supervisor, a participant information sheet and a consent form. This goes into the appendix once approved.

Every table uses the tester IDs **P1-P5**. Names never appear in the report.

> **Ethics:** confirmed by the developer that the UAT does not need a new ethics approval. For Appendix B, file the **Academic Research Ethics Disclaimer** form (`10.0 ETHICS-FORMS/DISCLAIMER-ETHICS-FORM`), signed by you and your supervisor, so the report shows the decision. Still give each tester the information sheet and consent form (D.2, D.3): informed consent is good practice and the report can say it was obtained.

---

# Part A: Before you start

## A.1 Checklist

| # | Item | Done |
|---|---|---|
| 1 | Ethics Disclaimer form signed by you and your supervisor (no new approval needed) | ☐ |
| 2 | Deployed app passes the post-deploy smoke test | ☐ |
| 3 | Test **learner** account with history prepared (`seed:demo -- --learner <email>`) for T7-T9 | ☐ |
| 4 | Test **educator** account promoted (`make-educator <email> DEMO`) for E1-E2 | ☐ |
| 5 | Demo class reseeded the day before, so Memory and Consistency show recent data | ☐ |
| 6 | Five participants booked (30-40 min each) | ☐ |
| 7 | Printed or online copies of B.1-B.5 ready | ☐ |
| 8 | Stopwatch or phone timer for task times | ☐ |

## A.2 Accounts used in a session

| Tasks | Account | Why |
|---|---|---|
| T1-T6 | The tester's own new account, created during T1 | Tests sign-up and first use exactly as a new learner meets them |
| T7-T9 | Shared test learner account with 21 days of history | A new account has too little data for the progress pages |
| E1-E2 | Shared test educator account, class DEMO | Lets students try the educator role without real class data |

After the study, delete the testers' accounts (database records with the UC26 procedure, and the Clerk account in the Clerk dashboard).

## A.3 Session script (about 35 minutes)

| Step | Time | What you do |
|---|---|---|
| 1 | 3 min | Welcome, hand over the information sheet (D.2), answer questions, collect the signed consent form (D.3). |
| 2 | 2 min | Background questionnaire (B.1). |
| 3 | 2 min | Explain: "I am testing the app, not you. Please think aloud. I will not help unless you are stuck for two minutes." |
| 4 | 20 min | Tasks T1-T9 and E1-E2 (B.2). After each task, ask the ease question (B.3). Record result, time and notes. |
| 5 | 8 min | Post-session questionnaires: APU form (B.4), SUS (B.5), objective statements (B.6), open questions (B.7). |
| 6 | 1 min | Thank the tester. Remind them they can withdraw. |

**Task result codes:** **S** = success without help, **H** = success with help, **F** = failed or gave up, **N/A** = could not apply (for example, no misses to redo in T5).

---

# Part B: 4.5.4 UAT Preparation (the instruments)

User acceptance testing was carried out with five higher education students on the deployed system. Each session combined task-based testing with four questionnaires: the five-criteria acceptance form used in this programme, the System Usability Scale (Brooke, 1996), six statements mapped to the project objectives, and four open questions. Because no lecturers were available, testers also completed two educator tasks on a test educator account over generated demonstration data; these results are reported as students acting as an educator, not as lecturer evaluation.

## B.1 Background questionnaire

| Question | Answer options |
|---|---|
| Q1. Gender | Female / Male / Prefer not to say |
| Q2. Age group | 18-20 / 21-24 / 25-29 / 30 or over |
| Q3. Programme of study (used as "Job Position" on the UAT form) | free text |
| Q4. Year of study | Year 1 / Year 2 / Year 3 / Year 4 / Postgraduate |
| Q5. Have you studied Japanese before? | Never / A little (kana only) / Beginner / Intermediate or above |
| Q6. Have you used a learning app with reviews or flashcards (for example Duolingo, Anki, Quizlet)? | Never / Once or twice / Regularly |
| Q7. Device used in this session | Laptop / Phone / Tablet |
| Q8. Browser | Chrome / Safari / Edge / Firefox / Other |

Gender, age and occupation also fill the Respondent Demographic Profile (Appendix G), which the guideline requires.

**Who counts as a tester.** The guideline requires the target audience, not friends. Recruit higher education students who are learning, or want to learn, Japanese.

## B.2 Task sheet

Read each task aloud as written. Do not name buttons or pages beyond what the task says.

| ID | Task given to the tester | Success when | Use case | Objective |
|---|---|---|---|---|
| T1 | "Create an account and get through the welcome screens. Set a daily goal you would actually use." | Reaches Home with a goal set and Terms accepted | UC01, UC03 | — |
| T2 | "Start learning your first topic." | Finishes the lesson cards and reaches the first question | UC05, UC06 | 1.4.4 |
| T3 | "Complete one practice session." | Reaches the "Session complete" summary | UC07, UC08 | 1.4.1, 1.4.4 |
| T4 | "During a session, find out why the app chose a question for you." | Opens the reason chip and can say the reason in their own words | UC07 | 1.4.4 |
| T5 | "Practise only the questions you got wrong in that session." | Starts the redo from the summary (N/A if no misses) | UC09 | 1.4.3 |
| T6 | "Start another session, leave it halfway, then carry on where you stopped." | Leaves with the X and resumes from the "Session in progress" card | UC10 | — |
| T7 | *(test learner account)* "Find which items you are about to forget, and when." | Opens Memory and names an item from "Needs you now" or the "If you stop reviewing" card | UC12 | 1.4.2, 1.4.5 |
| T8 | *(test learner account)* "Find your weakest topic and how accurate you are." | Names a weak topic (Topics or Accuracy) and the accuracy figure | UC13, UC14 | 1.4.3, 1.4.5 |
| T9 | *(test learner account)* "Download a copy of all your answers." | A CSV file is downloaded | UC17 | 1.4.1 |
| E1 | *(test educator account)* "Find the topic the class finds hardest." | Names the top row of the Topics table on the educator page | UC19 | 1.4.5 |
| E2 | *(test educator account)* "Pick one learner and find the questions they miss most." | Opens a learner and expands a topic to its missed questions | UC20 | 1.4.5 |

## B.3 After-task ease question (asked after every task)

> "Overall, how easy or difficult was that task?"
> 1 = Very difficult · 2 · 3 · 4 · 5 · 6 · 7 = Very easy

## B.4 User Acceptance Testing form (format from the FYP guideline, 4.5.1.2)

| Field | Entry |
|---|---|
| Name of the Tester | (pseudonym, e.g. P1) |
| Job Position | Student, <programme> |
| Date | |
| Time start | |
| Time end | |

| Name of parameter / Testing category | Excellent (5) points | Very Good (4) points | Fair (2-3) points | Poor (1-0) points |
|---|---|---|---|---|
| Meeting objectives | | | | |
| User-friendly | | | | |
| Overall performance | | | | |
| Security | | | | |
| Error-free | | | | |

| Feedback from the Tester | Response from the Developer |
|---|---|
| | |

Guidance for testers on each category:

- **Meeting objectives:** the system does what it says (plans practice, tracks memory and mastery, shows progress).
- **User-friendly:** easy to learn and use without help.
- **Overall performance:** pages and answers respond quickly.
- **Security:** sign-in works, and only your own data is shown.
- **Error-free:** no crashes, broken pages or wrong results.

## B.5 System Usability Scale (Brooke, 1996)

Scale: 1 = Strongly disagree, 5 = Strongly agree. "System" here means the Adaptive Learning app.

| # | Statement | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| S1 | I think that I would like to use this system frequently. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S2 | I found the system unnecessarily complex. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S3 | I thought the system was easy to use. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S4 | I think that I would need the support of a technical person to be able to use this system. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S5 | I found the various functions in this system were well integrated. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S6 | I thought there was too much inconsistency in this system. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S7 | I would imagine that most people would learn to use this system very quickly. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S8 | I found the system very cumbersome to use. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S9 | I felt very confident using the system. | ☐ | ☐ | ☐ | ☐ | ☐ |
| S10 | I needed to learn a lot of things before I could get going with this system. | ☐ | ☐ | ☐ | ☐ | ☐ |

**Scoring:** odd items contribute (answer − 1); even items contribute (5 − answer). SUS = sum of contributions × 2.5, giving 0-100. A score of 68 is the commonly cited average (Sauro, 2011).

## B.6 Objective statements

Scale: 1 = Strongly disagree, 5 = Strongly agree.

| # | Statement | Objective | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|---|
| O1 | The app kept an accurate record of what I answered and how fast. | 1.4.1 | ☐ | ☐ | ☐ | ☐ | ☐ |
| O2 | The Memory page helped me understand what I was likely to forget. | 1.4.2 | ☐ | ☐ | ☐ | ☐ | ☐ |
| O3 | The app correctly showed which topics I was weak or strong in. | 1.4.3 | ☐ | ☐ | ☐ | ☐ | ☐ |
| O4 | The questions the app chose felt suitable for my level. | 1.4.4 | ☐ | ☐ | ☐ | ☐ | ☐ |
| O5 | The reason shown for each question made sense to me. | 1.4.4 | ☐ | ☐ | ☐ | ☐ | ☐ |
| O6 | The progress pages told me clearly where I stand. | 1.4.5 | ☐ | ☐ | ☐ | ☐ | ☐ |
| O7 | The educator page would let a lecturer see where a class struggles. | 1.4.5 | ☐ | ☐ | ☐ | ☐ | ☐ |
| O8 | I would trust this app to decide what I revise, instead of choosing myself. | 1.4.6 | ☐ | ☐ | ☐ | ☐ | ☐ |

## B.7 Open questions

1. What did you like most about the app?
2. What was confusing or frustrating?
3. Was there anything you expected the app to do that it did not?
4. Would you use it to study? Why or why not?

---

# Part C: 5.2 User Acceptance Testing Results (blank, fill after the sessions)

## C.1 Participants

**Appendix G: Respondent Demographic Profile** (the guideline's format; pseudonyms only)

| Participant | Gender | Age | Occupation |
|---|---|---|---|
| P1 | | | Student, |
| P2 | | | Student, |
| P3 | | | Student, |
| P4 | | | Student, |
| P5 | | | Student, |

**Background (for 5.2)**

| Tester | Year | Prior Japanese | Used review apps | Device | Browser | Date |
|---|---|---|---|---|---|---|
| P1 | | | | | | |
| P2 | | | | | | |
| P3 | | | | | | |
| P4 | | | | | | |
| P5 | | | | | | |

## C.2 Task completion (S / H / F / N/A)

| Task | P1 | P2 | P3 | P4 | P5 | Success without help |
|---|---|---|---|---|---|---|
| T1 Register and onboard | | | | | | /5 |
| T2 Start the first topic | | | | | | /5 |
| T3 Complete a session | | | | | | /5 |
| T4 Find why a question was chosen | | | | | | /5 |
| T5 Redo the misses | | | | | | /5 |
| T6 Leave and resume | | | | | | /5 |
| T7 Find what is slipping | | | | | | /5 |
| T8 Find the weakest topic | | | | | | /5 |
| T9 Download answers | | | | | | /5 |
| E1 Class's hardest topic | | | | | | /5 |
| E2 One learner's misses | | | | | | /5 |
| **Total** | | | | | | **/55** |

Completion rate without help = number of S ÷ (55 − number of N/A).

## C.3 Task time (seconds)

| Task | P1 | P2 | P3 | P4 | P5 | Median |
|---|---|---|---|---|---|---|
| T1 | | | | | | |
| T2 | | | | | | |
| T3 | | | | | | |
| T4 | | | | | | |
| T5 | | | | | | |
| T6 | | | | | | |
| T7 | | | | | | |
| T8 | | | | | | |
| T9 | | | | | | |
| E1 | | | | | | |
| E2 | | | | | | |

## C.4 Ease rating per task (1-7)

| Task | P1 | P2 | P3 | P4 | P5 | Mean |
|---|---|---|---|---|---|---|
| T1 | | | | | | |
| T2 | | | | | | |
| T3 | | | | | | |
| T4 | | | | | | |
| T5 | | | | | | |
| T6 | | | | | | |
| T7 | | | | | | |
| T8 | | | | | | |
| T9 | | | | | | |
| E1 | | | | | | |
| E2 | | | | | | |

## C.5 Filled UAT forms (one per tester)

Repeat this block for P1-P5, in the format of B.4.

### P1

| Field | Entry |
|---|---|
| Tester ID | P1 |
| Role | Learner (and educator tasks on a test account) |
| Date | |
| Start / end time | |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | |
| User-friendly | |
| Overall performance | |
| Security | |
| Error-free | |
| **Total** | **/25** |

Tester's feedback:

Developer's response:

### P2

| Field | Entry |
|---|---|
| Tester ID | P2 |
| Role | Learner (and educator tasks on a test account) |
| Date | |
| Start / end time | |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | |
| User-friendly | |
| Overall performance | |
| Security | |
| Error-free | |
| **Total** | **/25** |

Tester's feedback:

Developer's response:

### P3

| Field | Entry |
|---|---|
| Tester ID | P3 |
| Role | Learner (and educator tasks on a test account) |
| Date | |
| Start / end time | |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | |
| User-friendly | |
| Overall performance | |
| Security | |
| Error-free | |
| **Total** | **/25** |

Tester's feedback:

Developer's response:

### P4

| Field | Entry |
|---|---|
| Tester ID | P4 |
| Role | Learner (and educator tasks on a test account) |
| Date | |
| Start / end time | |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | |
| User-friendly | |
| Overall performance | |
| Security | |
| Error-free | |
| **Total** | **/25** |

Tester's feedback:

Developer's response:

### P5

| Field | Entry |
|---|---|
| Tester ID | P5 |
| Role | Learner (and educator tasks on a test account) |
| Date | |
| Start / end time | |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | |
| User-friendly | |
| Overall performance | |
| Security | |
| Error-free | |
| **Total** | **/25** |

Tester's feedback:

Developer's response:

## C.6 Five-criteria summary

| Criterion | P1 | P2 | P3 | P4 | P5 | Mean (of 5) |
|---|---|---|---|---|---|---|
| Meeting objectives | | | | | | |
| User-friendly | | | | | | |
| Overall performance | | | | | | |
| Security | | | | | | |
| Error-free | | | | | | |
| **Total (of 25)** | | | | | | |

## C.7 SUS answers and scores

Enter the raw answer (1-5). The score row uses the formula in B.5.

| Item | P1 | P2 | P3 | P4 | P5 |
|---|---|---|---|---|---|
| S1 | | | | | |
| S2 | | | | | |
| S3 | | | | | |
| S4 | | | | | |
| S5 | | | | | |
| S6 | | | | | |
| S7 | | | | | |
| S8 | | | | | |
| S9 | | | | | |
| S10 | | | | | |
| **SUS score (0-100)** | | | | | |

| Statistic | Value |
|---|---|
| Mean SUS | |
| Lowest / highest | |
| Compared with the 68 average | above / below by ___ |

## C.8 Objective statements (1-5)

| Statement | Objective | P1 | P2 | P3 | P4 | P5 | Mean | Agree (4-5) |
|---|---|---|---|---|---|---|---|---|
| O1 Accurate record of answers | 1.4.1 | | | | | | | /5 |
| O2 Memory page explains forgetting | 1.4.2 | | | | | | | /5 |
| O3 Weak and strong topics correct | 1.4.3 | | | | | | | /5 |
| O4 Questions suited my level | 1.4.4 | | | | | | | /5 |
| O5 Reasons made sense | 1.4.4 | | | | | | | /5 |
| O6 Progress pages clear | 1.4.5 | | | | | | | /5 |
| O7 Educator page useful | 1.4.5 | | | | | | | /5 |
| O8 Would trust it to choose | 1.4.6 | | | | | | | /5 |

## C.9 Open answers

| Tester | Liked most | Confusing or frustrating | Expected but missing | Would use it? Why |
|---|---|---|---|---|
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |
| P4 | | | | |
| P5 | | | | |

## C.10 Issues found

| # | Issue | Task | Testers affected | Severity (high / medium / low) | Fixed? | Change made |
|---|---|---|---|---|---|---|
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |

Severity: **high** blocks the task; **medium** causes delay or help; **low** is cosmetic or a suggestion.

## C.11 Summary (write after filling C.1-C.10)

*Replace each bracket with the real figure.*

Five students tested the deployed system between [date] and [date]. Across the eleven tasks they succeeded without help in [n] of [n] applicable attempts ([n]%). The hardest task was [task], where [n] of 5 needed help because [reason]. The mean SUS score was [n] (range [n]-[n]), [above / below] the commonly cited average of 68. On the five-criteria form the mean total was [n] of 25; the highest-rated criterion was [criterion] ([n]) and the lowest was [criterion] ([n]).

Against the objectives, [n] of 5 testers agreed the reasons for questions made sense (O5) and [n] of 5 agreed the progress pages showed where they stand (O6). [n] of 5 would trust the app to choose what they revise (O8).

Three themes came out of the open answers:

1. **[Theme].** [n] testers said … ("[short quote]", P[n]).
2. **[Theme].** …
3. **[Theme].** …

As a result, [n] issues were fixed before submission ([list]), and [n] are listed under Recommendations (6.3).

**Limitations of this evaluation.** Five participants is enough to find most usability problems, but not to estimate usability for the whole student population. All testers were students; the educator tasks were done by students on generated data, so they do not show how lecturers would use the page. Sessions were short and did not measure learning over time; the adaptive-versus-static comparison in 5.3 addresses effectiveness instead.

---

# Part D: Ethics documents

*Not required: the developer confirmed no new approval is needed. D.1 is kept in case the supervisor asks for a Fast-Track form after all; D.2 and D.3 are still used in every session.*

## Former draft: a Fast-Track application for the UAT

The approved Fast-Track form covers only the pre-implementation questionnaire. The form itself says "any variation ... requires the appending of new ethical details", so the UAT needs its own approval. A new **Fast-Track Ethical Approval Form** (`10.0 ETHICS-FORMS/FAST_TRACT_ETHICS_FORM/Fast-Track Form.doc`) fits, because every answer below stays inside the fast-track rules. Submit it with D.2 (information sheet), D.3 (consent form) and Part B (the instruments), signed by your supervisor and the second academic signatory. Both forms then go into Appendix B.

## D.1 Answers for the Fast-Track checklist

| # | Question (abridged) | Answer | How |
|---|---|---|---|
| 1 | Describe the procedures to participants in advance? | Yes | Information sheet D.2, read before the session |
| 2 | Tell participants participation is voluntary? | Yes | D.2 and consent item 2 |
| 3 | Obtain written consent? | Yes | Consent form D.3 |
| 4 | If observational, ask consent to be observed? | Yes | Task sessions are observed; consent item 4 |
| 5 | Tell participants they may withdraw at any time? | Yes | D.2 and consent item 3 |
| 6 | Option to omit questions? | Yes | Stated in D.2 |
| 7 | Full confidentiality, not identifiable if published? | Yes | Pseudonyms P1-P5 |
| 8 | Opportunity to be debriefed? | Yes | Summary of results offered by email |
| 9 | Deliberately mislead participants? | No | |
| 10 | Realistic risk of physical or psychological distress? | No | Usability tasks only |
| 11 | Contentious or sensitive issues? | No | |
| 12 | Work with animals? | No | |
| 13 | Special groups (under 18, vulnerable, ...)? | No | Adults (18+) only |
| 14 | External funding or collaboration? | No | |

**Brief description of participants and procedure (under 150 words):**

> Five higher education students aged 18 or over, who are learning or interested in learning Japanese, will be invited to evaluate the developed web application, an adaptive learning system for Japanese kana and vocabulary. Each participant attends one 30-40 minute session. After reading the information sheet and signing the consent form, they answer short background questions, complete eleven tasks on the deployed system while thinking aloud, and then complete the programme's User Acceptance Testing form, the System Usability Scale, eight rating statements and four open questions. The researcher records task success, time and notes. No audio, video or screen recording is made. Participants are identified only by codes (P1-P5). Test accounts and their data are deleted after the study, and questionnaires are destroyed after the project is graded. Participants may stop or withdraw at any time without giving a reason.

That paragraph is 140 words.

## D.1a Background details (keep for the supervisor or a Full-Track form if requested)

| Item | Detail |
|---|---|
| Original approval | Fast-Track approval for the pre-implementation questionnaire (n = 30), IR Appendix B |
| What is new | A post-implementation user acceptance test of the developed system |
| Participants | 5 higher education students, aged 18 or over, recruited by invitation; no lecturers; no vulnerable groups |
| Procedure | One 30-40 minute session per participant: background questions, 11 tasks on the deployed web app with think-aloud, then the programme UAT form, the System Usability Scale, 8 rating statements and 4 open questions |
| Data collected | Questionnaire answers, task results and times, observer notes; the practice data the app records for the test account (answers, response times) |
| Not collected | No audio or video recording; no screen recording; no sensitive personal data |
| Identification | Testers are coded P1-P5 in all notes and in the report; the code list is kept separately and deleted after marking |
| Storage | Paper forms locked away or scanned to the researcher's university storage; app data in the project database (MongoDB Atlas) |
| Retention and deletion | Test accounts and their app data deleted after the study; questionnaire data kept until the project is graded, then deleted |
| Risks | Minimal: mild frustration with a task. Participants may stop at any time |
| Consent | Written informed consent before the session (D.3) |
| Withdrawal | Any time until the report is submitted, without giving a reason; their data is then removed |

## D.2 Participant information sheet

**Project:** AI-Driven Adaptive Learning Behaviour Analytics System
**Researcher:** Chan Hao Hean (TP080141), Asia Pacific University of Technology and Innovation
**Supervisor:** [name, email]

**What is this study?** I have built a web app that plans Japanese practice for you and shows how well you remember what you learned. I want to find out whether it is easy and useful to use.

**What will I do?** In one session of about 35 minutes you will create an account, try some tasks in the app while saying what you think, and answer short questionnaires.

**What is recorded?** Your answers to the questionnaires, whether each task worked and how long it took, and my notes. The app also stores the practice answers you give. Nothing is audio- or video-recorded.

**Will I be identified?** No. You are given a code (for example P3). Your name does not appear in the report.

**Do I have to take part?** No. You can stop at any time, skip any question you do not want to answer, and ask for your data to be removed until the report is submitted, without giving a reason.

**Are there any risks or benefits?** There are no known risks beyond mild frustration if a task is unclear. You will try a new way to learn Japanese kana, and your feedback will improve the system.

**What happens to the data?** It is used only for my final-year project report and is seen only by me and my supervisor. Your test account and its data are deleted after the study. Questionnaires are deleted after the project is graded.

**Can I see the results?** Yes. If you would like a short summary of the findings, tell me at the end of the session.

**Questions or concerns?** Contact me at [email] or my supervisor at [email].

## D.3 Consent form

**Title of the Final Year Project:** AI-Driven Adaptive Learning Behaviour Analytics System

**SECTION A (to be filled in by the participant).** Please read the Information Sheet carefully before completing this form. You may withdraw at any time without giving a reason.

| Field | Entry |
|---|---|
| Name of participant (optional) | |
| Age | |
| Gender | |

| # | Statement | Tick |
|---|---|---|
| 1 | I have read and understood the Information Sheet and had the chance to ask questions. | ☐ |
| 2 | I understand that taking part is voluntary and that I can stop at any time. | ☐ |
| 3 | I understand I can ask for my data to be removed until the report is submitted. | ☐ |
| 4 | I agree to be observed while I complete the tasks. | ☐ |
| 5 | I agree that my anonymous answers and quotes may be used in the final-year project report. | ☐ |
| 6 | I am 18 years of age or older. | ☐ |
| 7 | I agree to take part in this study. | ☐ |

**SECTION B (signature and agreement)**

| | Participant | Researcher |
|---|---|---|
| Name | | Chan Hao Hean |
| E-signature | | |
| Date of participation | | |

---

## References for this section

- Brooke, J. (1996). SUS: A "quick and dirty" usability scale. In P. W. Jordan, B. Thomas, B. A. Weerdmeester, & I. L. McClelland (Eds.), *Usability evaluation in industry* (pp. 189-194). Taylor & Francis.
- Nielsen, J., & Landauer, T. K. (1993). A mathematical model of the finding of usability problems. In *Proceedings of INTERACT '93 and CHI '93* (pp. 206-213). ACM.
- Sauro, J. (2011). *A practical guide to the System Usability Scale.* Measuring Usability LLC.
