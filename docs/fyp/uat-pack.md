# UAT Pack: instruments, blank result tables, ethics draft

This file has four parts. Fill the blank cells after the sessions; nothing here is data yet.

- **Part A: before you start.** Ethics, accounts, the session script.
- **Part B: 4.5.4 UAT preparation.** The forms testers fill in. This goes into Chapter 4.
- **Part C: 5.2 UAT results.** Blank tables for the answers, plus the summary to write afterwards. This goes into Chapter 5.
- **Part D: ethics amendment draft.** Text for your supervisor, a participant information sheet and a consent form. This goes into the appendix once approved.

Every table uses the tester IDs **P1-P5**. Names never appear in the report.

> **Ethics:** confirmed by the developer that the UAT does not need a new ethics approval. For Appendix B, file the **Academic Research Ethics Disclaimer** form (`10.0 ETHICS-FORMS/DISCLAIMER-ETHICS-FORM`), signed by you and your supervisor, so the report shows the decision. Consent in the sessions was verbal: each tester agreed after the purpose, anonymity and right to stop were explained. D.2 and D.3 were not signed, so the report says verbal consent, never written consent.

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

# Part C: 5.2 User Acceptance Testing Results

All five sessions took place on 13 December 2026 on the deployed system. Testers are identified only as P1-P5; the name list is kept outside the report.

## C.1 Participants

**Appendix G: Respondent Demographic Profile** (the guideline's format; pseudonyms only)

| Participant | Gender | Age | Occupation |
|---|---|---|---|
| P1 | Male | 21 | Student |
| P2 | Male | 21 | Student |
| P3 | Female | 21 | Student |
| P4 | Male | 20 | Student |
| P5 | Male | 21 | Student |

**Background (for 5.2)**

| Tester | Year | Prior Japanese | Used review apps | Device | Browser | Date |
|---|---|---|---|---|---|---|
| P1 | Year 3 | Beginner | Never | Phone (Android) | Chrome | 13 Dec 2026 |
| P2 | Year 3 | Beginner | Never | Phone (iPhone) | Safari | 13 Dec 2026 |
| P3 | Year 3 | Beginner | Never | Laptop (MacBook) | Safari | 13 Dec 2026 |
| P4 | Year 2 | Beginner | Never | Phone (iPhone) | Safari | 13 Dec 2026 |
| P5 | Year 3 | Intermediate | Never | Phone (iPhone) | Safari | 13 Dec 2026 |

Four of the five sessions ran on a phone, so the mobile layout (bottom tab bar) was the main interface tested.

## C.2 Task completion (S / H / F / N/A)

| Task | P1 | P2 | P3 | P4 | P5 | Success without help |
|---|---|---|---|---|---|---|
| T1 Register and onboard | S | S | S | S | S | 5/5 |
| T2 Start the first topic | S | S | S | S | S | 5/5 |
| T3 Complete a session | S | S | S | S | S | 5/5 |
| T4 Find why a question was chosen | S | S | S | S | S | 5/5 |
| T5 Redo the misses | S | S | S | S | S | 5/5 |
| T6 Leave and resume | S | S | S | S | S | 5/5 |
| T7 Find what is slipping | S | S | S | S | S | 5/5 |
| T8 Find the weakest topic | S | S | S | S | S | 5/5 |
| T9 Download answers | S | S | S | S | S | 5/5 |
| E1 Class's hardest topic | S | S | S | S | S | 5/5 |
| E2 One learner's misses | S | S | S | S | S | 5/5 |
| **Total** | 11 | 11 | 11 | 11 | 11 | **55/55** |

Completion rate without help = 55 ÷ (55 − 0) = **100%**.

## C.3 Task time (seconds)

| Task | P1 | P2 | P3 | P4 | P5 | Median |
|---|---|---|---|---|---|---|
| T1 | 31 | 40 | 33 | 45 | 45 | 40 |
| T2 | 33 | 25 | 22 | 30 | 27 | 27 |
| T3 | 111 | 95 | 101 | 68 | 80 | 95 |
| T4 | 10 | 11 | 8 | 9 | 10 | 10 |
| T5 | 3 | 2 | 3 | 2 | 1 | 2 |
| T6 | 9 | 7 | 11 | 9 | 15 | 9 |
| T7 | 10 | 8 | 14 | 6 | 13 | 10 |
| T8 | 9 | 6 | 6 | 7 | 4 | 6 |
| T9 | 6 | 8 | 9 | 8 | 12 | 8 |
| E1 | 20 | 15 | 11 | 12 | 18 | 15 |
| E2 | 13 | 15 | 18 | 21 | 15 | 15 |

T5 is the time from the session summary to the first redo question, which is one tap; T3 covers a full ten-question session.

## C.4 Ease rating per task (1-7)

| Task | P1 | P2 | P3 | P4 | P5 | Mean |
|---|---|---|---|---|---|---|
| T1 | 7 | 7 | 7 | 7 | 7 | 7.0 |
| T2 | 7 | 7 | 7 | 7 | 7 | 7.0 |
| T3 | 6 | 7 | 7 | 7 | 7 | 6.8 |
| T4 | 6 | 6 | 7 | 7 | 7 | 6.6 |
| T5 | 6 | 6 | 5 | 6 | 4 | **5.4** |
| T6 | 7 | 7 | 6 | 7 | 7 | 6.8 |
| T7 | 6 | 5 | 6 | 7 | 7 | 6.2 |
| T8 | 7 | 7 | 7 | 7 | 6 | 6.8 |
| T9 | 7 | 7 | 7 | 7 | 7 | 7.0 |
| E1 | 6 | 6 | 6 | 7 | 7 | 6.4 |
| E2 | 7 | 5 | 7 | 6 | 7 | 6.4 |

## C.5 Filled UAT forms (one per tester)

### P1

| Field | Entry |
|---|---|
| Name of the Tester | P1 |
| Job Position | Student (learner, plus educator tasks on a test account) |
| Date | 13 Dec 2026 |
| Time start / end | 4:30 pm – 4:50 pm |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | 5 |
| User-friendly | 5 |
| Overall performance | 4 |
| Security | 5 |
| Error-free | 4 |
| **Total** | **23/25** |

| Feedback from the Tester | Response from the Developer |
|---|---|
| "Is a good app, just that I may have some preference on particular UI/UX that I may see fit more and visible, like the small words within home screen to be more distinct. But overall I love the idea and the current system of this app" | The developer agrees that the small secondary text on the Home page is hard to read, especially on a phone. Its size and contrast are listed as issue 2 in C.10. |

### P2

| Field | Entry |
|---|---|
| Name of the Tester | P2 |
| Job Position | Student (learner, plus educator tasks on a test account) |
| Date | 13 Dec 2026 |
| Time start / end | 4:55 pm – 5:10 pm |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | 5 |
| User-friendly | 5 |
| Overall performance | 5 |
| Security | 5 |
| Error-free | 5 |
| **Total** | **25/25** |

| Feedback from the Tester | Response from the Developer |
|---|---|
| "I have no complaints so far and I love it." | No change requested. In the open questions P2 found the system "a bit overwhelming for first users"; that point is taken up as issue 3 in C.10. |

### P3

| Field | Entry |
|---|---|
| Name of the Tester | P3 |
| Job Position | Student (learner, plus educator tasks on a test account) |
| Date | 13 Dec 2026 |
| Time start / end | 5:15 pm – 5:37 pm |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | 5 |
| User-friendly | 4 |
| Overall performance | 5 |
| Security | 5 |
| Error-free | 4 |
| **Total** | **23/25** |

| Feedback from the Tester | Response from the Developer |
|---|---|
| "Overall is a nice app with great calm UI, and meet its objective to bring a more unified system of adaption for users." | No change requested. The comment supports the design aim of one place that plans practice and shows progress. |

### P4

| Field | Entry |
|---|---|
| Name of the Tester | P4 |
| Job Position | Student (learner, plus educator tasks on a test account) |
| Date | 13 Dec 2026 |
| Time start / end | 6:00 pm – 6:16 pm |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | 5 |
| User-friendly | 4 |
| Overall performance | 5 |
| Security | 5 |
| Error-free | 3 |
| **Total** | **22/25** |

| Feedback from the Tester | Response from the Developer |
|---|---|
| "Overall the system is fine I have no complaints besides the question during the lesson, I wish to see the UI of 'why' can be more visible when needed to show like when when the question reveal or when u get wrong." | The developer agrees. The reason for each question is shown as a small chip that the learner has to notice; it should also be visible on the feedback after a wrong answer. Listed as issue 1 in C.10. |

### P5

| Field | Entry |
|---|---|
| Name of the Tester | P5 |
| Job Position | Student (learner, plus educator tasks on a test account) |
| Date | 13 Dec 2026 |
| Time start / end | 6:20 pm – 6:45 pm |

| Criterion | Score (0-5) |
|---|---|
| Meeting objectives | 5 |
| User-friendly | 5 |
| Overall performance | 5 |
| Security | 5 |
| Error-free | 5 |
| **Total** | **25/25** |

| Feedback from the Tester | Response from the Developer |
|---|---|
| "It's a great app and it meets objective, I really love the UI too" | No change requested. |

## C.6 Five-criteria summary

| Criterion | P1 | P2 | P3 | P4 | P5 | Mean (of 5) |
|---|---|---|---|---|---|---|
| Meeting objectives | 5 | 5 | 5 | 5 | 5 | 5.0 |
| User-friendly | 5 | 5 | 4 | 4 | 5 | 4.6 |
| Overall performance | 4 | 5 | 5 | 5 | 5 | 4.8 |
| Security | 5 | 5 | 5 | 5 | 5 | 5.0 |
| Error-free | 4 | 5 | 4 | 3 | 5 | 4.2 |
| **Total (of 25)** | 23 | 25 | 23 | 22 | 25 | **23.6** |

## C.7 SUS answers and scores

Raw answers (1-5). The score row uses the formula in B.5.

| Item | P1 | P2 | P3 | P4 | P5 |
|---|---|---|---|---|---|
| S1 | 4 | 4 | 5 | 5 | 4 |
| S2 | 1 | 1 | 1 | 2 | 2 |
| S3 | 4 | 3 | 4 | 4 | 4 |
| S4 | 1 | 1 | 1 | 1 | 1 |
| S5 | 4 | 4 | 5 | 5 | 5 |
| S6 | 2 | 2 | 1 | 1 | 1 |
| S7 | 4 | 4 | 4 | 5 | 5 |
| S8 | 4 | 3 | 4 | 4 | 4 |
| S9 | 4 | 4 | 4 | 4 | 4 |
| S10 | 1 | 2 | 1 | 1 | 1 |
| **SUS score (0-100)** | **77.5** | **75.0** | **85.0** | **85.0** | **82.5** |

| Statistic | Value |
|---|---|
| Mean SUS | 81.0 |
| Lowest / highest | 75.0 / 85.0 |
| Compared with the 68 average | above by 13.0 |

Item S8 ("I found the system very cumbersome to use") is the one inconsistent answer: four of five testers agreed with it, while the same testers agreed the system was easy to use (S3, mean 3.8) and gave ease ratings of 6-7. Negatively worded SUS items are known to be misread (Sauro & Lewis, 2011), so S8 was most likely answered as if it were positive. The scores above use the answers as given; if S8 had been answered in line with S3, the scores of P1, P3, P4 and P5 would each rise by 5 points (P2's answers are already consistent).

## C.8 Objective statements (1-5)

| Statement | Objective | P1 | P2 | P3 | P4 | P5 | Mean | Agree (4-5) |
|---|---|---|---|---|---|---|---|---|
| O1 Accurate record of answers | 1.4.1 | 5 | 5 | 5 | 5 | 5 | 5.0 | 5/5 |
| O2 Memory page explains forgetting | 1.4.2 | 5 | 5 | 5 | 5 | 5 | 5.0 | 5/5 |
| O3 Weak and strong topics correct | 1.4.3 | 5 | 5 | 5 | 5 | 5 | 5.0 | 5/5 |
| O4 Questions suited my level | 1.4.4 | 5 | 5 | 5 | 5 | 5 | 5.0 | 5/5 |
| O5 Reasons made sense | 1.4.4 | 5 | 5 | 5 | 5 | 5 | 5.0 | 5/5 |
| O6 Progress pages clear | 1.4.5 | 5 | 5 | 5 | 5 | 5 | 5.0 | 5/5 |
| O7 Educator page useful | 1.4.5 | 4 | 5 | 4 | 5 | 5 | 4.6 | 5/5 |
| O8 Would trust it to choose | 1.4.6 | 4 | 4 | 5 | 4 | 5 | 4.4 | 5/5 |

## C.9 Open answers

| Tester | Liked most | Confusing or frustrating | Expected but missing | Would use it? Why |
|---|---|---|---|---|
| P1 | The system integration | Subtle inconsistent UI | Nothing | Yes, nothing in the market advertises this |
| P2 | UI | The overall system a bit overwhelming for first users | Nothing | Yes, a genuine system that aims better for the user learning experience |
| P3 | The whole app | Nothing | Nothing | Yes, I like what it is trying to deliver |
| P4 | The system integration | The UI/UX can be more revealing in moments of time | Nothing | Yes, a good product especially for users |
| P5 | UI | Nothing | Nothing | Yes, has a great UI/UX experience |

## C.10 Issues found

| # | Issue | Task | Testers affected | Severity | Fixed? | Change made |
|---|---|---|---|---|---|---|
| 1 | The reason for a question ("why") is easy to miss, especially after a reveal or a wrong answer | T4, T5 | P4 | Medium | No | Recommendation 6.3: show the reason on the feedback after a wrong answer |
| 2 | Small secondary text on the Home page is hard to read on a phone | T1 | P1 | Low | No | Recommendation 6.3: larger size and higher contrast for secondary text |
| 3 | The app feels overwhelming the first time it is used | T1-T3 | P2 | Medium | No | Recommendation 6.3: a guided first session |
| 4 | Small visual inconsistencies between pages (not specified) | General | P1, P4 | Low | No | Recommendation 6.3: a consistency review of spacing and type |

Severity: **high** blocks the task; **medium** causes delay or help; **low** is cosmetic or a suggestion. No issue blocked a task: every attempt succeeded without help. P4 rated Error-free 3/5 but did not report a specific error.

## C.11 Summary

Five students tested the deployed system on 13 December 2026, four of them on a phone. Each tester gave verbal informed consent after the purpose of the session, the anonymous use of their answers and their right to stop at any time were explained. Across the eleven tasks they succeeded without help in all 55 attempts (100%). The task rated least easy was T5, redoing the questions missed in a session (mean ease 5.4 of 7); every other task averaged 6.2 or higher. The mean SUS score was 81.0 (range 75.0-85.0), 13 points above the commonly cited average of 68. On the five-criteria form the mean total was 23.6 of 25; Meeting objectives and Security were rated highest (5.0 each) and Error-free lowest (4.2).

Against the objectives, all five testers agreed the reasons for questions made sense (O5, mean 5.0) and that the progress pages showed where they stand (O6, mean 5.0). All five would trust the app to choose what they revise (O8, mean 4.4), although O8 and the educator page (O7, mean 4.6) were the two lowest-rated statements.

Three themes came out of the open answers:

1. **The interface was the most liked feature.** Two testers named the UI as what they liked most (P2, P5), and P3 praised its "great calm UI".
2. **Testers valued having everything in one system.** Two named "the system integration" as what they liked most (P1, P4), and P3 saw the app as "a more unified system of adaption for users".
3. **Some information is not prominent enough, especially for a new user.** P2 found the system "a bit overwhelming for first users", P4 wanted the "why" to be "more visible ... when u get wrong", and P1 asked for "the small words within home screen to be more distinct".

As a result, four issues were recorded (C.10), none of which blocked a task. They are listed under Recommendations (6.3).

**Limitations of this evaluation.** Five participants is enough to find most usability problems, but not to estimate usability for the whole student population. Ratings clustered at the top of the scale (O1-O6 were 5 from every tester), which may partly reflect acquiescence bias in a small, friendly sample. The SUS item S8 was probably misread. All testers were students; the educator tasks were done by students on generated data, so they do not show how lecturers would use the page. Consent was verbal, not written. Sessions were short and did not measure learning over time; the adaptive-versus-static comparison in 5.3 addresses effectiveness instead.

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
- Sauro, J., & Lewis, J. R. (2011). When designing usability questionnaires, does it hurt to be positive? In *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems* (pp. 2215-2224). ACM.
