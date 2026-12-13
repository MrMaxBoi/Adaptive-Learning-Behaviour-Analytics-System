# 4.6 Screenshots

All screenshots are of the deployed system (the Railway build at commit `f8147e5`), taken at 1280 x 800 except the phone view, which is 390 x 844. The learner pages use the test learner account `Tester`, which was given 21 days of demo history with `npm run seed:demo -- --learner`; the educator pages use the test educator on class DEMO. All names on the educator pages are pseudonyms derived from account ids. The figures are numbered in the order they should appear; renumber them in Word when the surrounding figures are final.

| Figure | File | Screen | Caption and description |
|---|---|---|---|
| S01 | `screenshots/01-sign-in.png` | `/sign-in` | **Sign in.** The panel on the left is the product statement with a live retention example; the right is the Clerk sign-in form (Google or email and password). |
| S02 | `screenshots/02-sign-up.png` | `/sign-up` | **Create an account.** The same split panel, headed "Start your first plan." |
| S03 | `screenshots/03-terms.png` | `/terms` | **Terms of Service.** Nine sections, with the effective date and version at the top. |
| S04 | `screenshots/04-privacy.png` | `/privacy` | **Privacy Policy.** Ten sections covering what is stored and why. |
| S05 | `screenshots/05-accept-terms.png` | `/accept-terms` | **Re-acceptance.** Shown when the stored version is older than the current one; the button stays disabled until the box is ticked. |
| S06 | `screenshots/06-home.png` | `/` | **Home.** The date, greeting and streak, today's plan with the start button, the coach's three suggestions, the AI/built-in reading, and the four "Where you stand" cards. |
| S07 | `screenshots/07-practice-start.png` | `/practice` | **Practice.** The "next up" card with its reason, and the mixed session card showing the share of due reviews, weak topics, new items and refreshers. |
| S08 | `screenshots/08-topics.png` | `/progress/topics` | **Topics.** Mastery in short, then Hiragana, Katakana and N5 vocabulary, each topic with its mastery and due count. |
| S09 | `screenshots/09-topic-detail.png` | `/progress/topics/hira-m` | **Topic detail.** Status, percent remembered, due count and one tile per item with its recall. |
| S10 | `screenshots/10-lesson.png` | `/practice` (lesson) | **Topic lesson.** Card 1 of 5 with the kana, a mnemonic and "Hear it"; Back is disabled on the first card. |
| S11 | `screenshots/11-question-mcq.png` | `/practice` (question) | **Question.** A multiple-choice question with the reason chip and, on the first question, the hint that explains the chip. |
| S12 | `screenshots/12-feedback-wrong.png` | `/practice` (feedback) | **Feedback after a wrong answer.** The chosen option in red, the correct one in green, the explanation, and the interval reset for the next review. |
| S13 | `screenshots/13-leave-dialog.png` | `/practice` (dialog) | **Leaving a session.** The confirmation offers "Keep practising" or "Leave"; answers already given are kept. |
| S14 | `screenshots/14-practice-resume.png` | `/practice` | **Resume.** The in-progress card shows the count answered and offers Resume or Discard. |
| S15 | `screenshots/15-summary.png` | `/practice` (summary) | **Session summary.** Verdict, right/answers/average, what the app did with the schedule, the items to redo, and the next actions. |
| S16 | `screenshots/16-memory.png` | `/progress/memory` | **Memory.** Retention in short, the three groups (needs you now, coming up, holding strong), the projection, and the comparison with a fixed course. |
| S17 | `screenshots/17-item-card.png` | Memory item | **Item card.** Memory now, next review, right/answers and timing, the recall curve, and the review history. |
| S18 | `screenshots/18-accuracy.png` | `/progress/accuracy` | **Accuracy and speed.** The headline percentage and band, the daily line, the day list, and the three causes of misses. |
| S19 | `screenshots/19-accuracy-day.png` | Accuracy day sheet | **Day detail.** One day's questions, accuracy, active minutes, sessions, topics and missed items. |
| S20 | `screenshots/20-habits.png` | `/progress/habits` | **Habits.** Streak, the month's calendar shaded by activity, and the month's totals. |
| S21 | `screenshots/21-habits-day.png` | Habits day sheet | **Habits day detail.** The same day view reached from the calendar, with the sessions and missed items. |
| S22 | `screenshots/22-profile.png` | `/profile` | **Profile.** Email, role, display name, the CSV export, replaying the intro, and the accepted legal version and date. |
| S23 | `screenshots/23-welcome-1.png` | `/welcome` | **Welcome, screen 1.** "You won't decide what to study." with the preview of today's plan; Back is disabled. |
| S24 | `screenshots/24-welcome-2.png` | `/welcome` | **Welcome, screen 2.** "It remembers for you." |
| S25 | `screenshots/25-welcome-3.png` | `/welcome` | **Welcome, screen 3.** The daily goal and the Terms box, which must be ticked before starting. |
| S26 | `screenshots/26-phone-home.png` | `/` at 390 px | **Phone layout.** The top-bar text links are replaced by the bottom tab bar; the cards stack in one column. |
| S27 | `screenshots/27-educator-overview.png` | `/educator` | **Educator class review.** Class summary, the four cards, period and segment controls, then the memory, topics, accuracy and consistency sections. |
| S28 | `screenshots/28-educator-learner.png` | `/educator` (learner) | **Learner detail.** Pseudonym, flag and stage, a written summary, the four cards, and topics that expand to the missed questions. |

## Notes for the write-up

- **Sample data.** The learner figures come from the seeded demo history, not from a real learner. Say so in the text so the numbers are not read as findings; the evaluation results are in Chapter 5.
- **Pseudonyms.** The educator pages show `learner-xxxx` identifiers only; no names or email addresses appear.
- **One reading per figure.** Each caption above is written so it can sit under the figure without repeating the paragraph text.
