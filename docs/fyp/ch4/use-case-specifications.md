# 4.2.2 Use Case Specifications

Format follows the exemplar documents: Use Case, Description, Actor, Pre-condition, Post-condition, Standard Process, Alternative Flow, Exception Flow.

Error messages in quotation marks are the exact strings the system returns (server `routes/` and `services/`, client `pages/`). Messages produced by Clerk's own sign-in widget are described, not quoted, because Clerk owns that text.

In every specification, "the system" means the web application and its API together.

---

## Use Case 1: Register Account

| | |
|---|---|
| **Use Case** | Register Account |
| **Description** | Allows a visitor to create an account through Clerk using Google or an email address and password. The system creates a matching user record with the Learner role on first sign-in. |
| **Actor** | 1. Registered User (visitor) <br> 2. Clerk (external) |
| **Pre-condition** | 1. The visitor does not have an account. <br> 2. The system and Clerk are online. |
| **Post-condition** | 1. A Clerk account exists for the visitor. <br> 2. A user record with role `learner` is created in the database. <br> 3. The user is signed in and redirected to first-run onboarding (UC03). |
| **Standard Process** | 1. The visitor opens the sign-up page (`/sign-up`). <br> 2. The system displays the Clerk sign-up form. <br> 3. The visitor enters an email address and password. <br> 4. Clerk verifies the email address with a one-time code. <br> 5. Clerk creates the account and starts a session. <br> 6. The system receives the first authenticated request and creates the user record with role `learner`. <br> 7. The system redirects the user to the Terms acceptance and welcome screens (UC03). |
| **Alternative Flow** | A1. Register with Google <br> • At step 3 the visitor selects "Continue with Google". <br> • Google authenticates the visitor and returns to Clerk. <br> • The flow continues from step 5. |
| **Exception Flow** | E1. Email already registered <br> • Clerk rejects the form and asks the visitor to sign in instead. <br> E2. Invalid or weak password <br> • Clerk displays the password requirement and does not create the account. <br> E3. Wrong verification code <br> • Clerk displays an error and lets the visitor request a new code. |

## Use Case 2: Sign In

| | |
|---|---|
| **Use Case** | Sign In |
| **Description** | Allows a Learner or Educator to sign in through Clerk and reach the pages permitted by their role. |
| **Actor** | 1. Registered User (Learner or Educator) <br> 2. Clerk (external) |
| **Pre-condition** | 1. The user has a registered account. <br> 2. The system and Clerk are online. |
| **Post-condition** | 1. A Clerk session is active. <br> 2. Every API request carries a valid session token. <br> 3. The user sees Home; an Educator also sees the "Educator" navigation link. |
| **Standard Process** | 1. The user opens the system and is redirected to `/sign-in`. <br> 2. The system displays the Clerk sign-in form. <br> 3. The user enters their email address and password. <br> 4. Clerk validates the credentials and starts a session. <br> 5. The system loads the user's profile (`GET /me`). <br> 6. The system shows the navigation for the user's role and opens Home. |
| **Alternative Flow** | A1. Sign in with Google: at step 3 the user selects "Continue with Google"; the flow continues from step 4. <br> A2. First sign-in or outdated Terms: at step 6 the system redirects to UC03 instead of Home. |
| **Exception Flow** | E1. Wrong password or unknown email <br> • Clerk displays an error and the user stays on the sign-in page. <br> E2. Unauthenticated request to the API <br> • The API returns 401 "Sign in required." and the client returns the user to sign-in. |

## Use Case 3: Complete First-Run Onboarding

| | |
|---|---|
| **Use Case** | Complete First-Run Onboarding (includes Accept Terms and Privacy Policy) |
| **Description** | Introduces a new learner to how the system works in three screens, records their display name and daily goal, and records acceptance of the current Terms of Service and Privacy Policy. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner is signed in. <br> 2. The learner has not completed onboarding, or has not accepted the current version of the Terms. |
| **Post-condition** | 1. `onboardedAt` is recorded on the user. <br> 2. `termsAcceptedAt` and `termsVersion` are recorded with the current version. <br> 3. The chosen display name and daily goal are saved. <br> 4. The learner is taken to Home. |
| **Standard Process** | 1. The system opens `/welcome` and shows screen 1 of 3, "You won't decide what to study.", with a preview of today's plan. <br> 2. The learner continues to screen 2, "It remembers for you." <br> 3. The learner continues to screen 3, "Set your daily goal.", and chooses a goal. <br> 4. The learner ticks the box accepting the Terms of Service and Privacy Policy. <br> 5. The learner confirms. <br> 6. The system sends one request (`POST /me/onboarding`) containing the goal, the name and the acceptance. <br> 7. The server stamps the acceptance date and the current Terms version, and records the onboarding time. <br> 8. The system opens Home. |
| **Alternative Flow** | A1. Skip the intro <br> • At step 1 or 2 the learner selects "Skip the intro". <br> • The system jumps to the final screen; the Terms box must still be ticked (step 4). <br> A2. Terms updated for an existing user <br> • The system opens `/accept-terms` ("Before you continue.") instead of the tour. <br> • The learner ticks the box and selects "Accept and continue →". <br> A3. Sign out instead <br> • The learner selects "Sign out" on the welcome screen; nothing is recorded. |
| **Exception Flow** | E1. Terms not accepted <br> • The client shows "Accept the Terms of Service and Privacy Policy to continue." <br> • If the request reaches the server without acceptance, it returns 400 `terms_required` with the same message. <br> E2. Account cannot be loaded <br> • The system shows "Could not load your account." |

## Use Case 4: Start Adaptive Practice Session

| | |
|---|---|
| **Use Case** | Start Adaptive Practice Session (includes Build Session Plan) |
| **Description** | Starts a mixed session across the topics the learner has uncovered. The system determines the learner's stage, fills the session from due-review, weak-skill and new-content pools in stage-specific proportions, records a reason for every question, and chooses each question's format by how well the item is known. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner is signed in and onboarded. <br> 2. The learner has uncovered at least one topic by opening its lesson (UC06) or practising it. <br> 3. No unfinished session is open, or the learner has chosen to replace it (UC10). |
| **Post-condition** | 1. A session record exists with strategy `adaptive`, a start time and a stored plan. <br> 2. Every planned question has a reason: `due_review`, `weak_skill`, `new_content` or `reinforcement`. <br> 3. Any previously open session is closed (deleted if it had no answers, otherwise marked abandoned). <br> 4. The first question is displayed. |
| **Standard Process** | 1. The learner opens Practice. <br> 2. The system shows the "Mixed session" card. <br> 3. The learner selects "Start mixed session →". <br> 4. The system loads the learner's memory, mastery and exposure records. <br> 5. The system determines the learner's stage. <br> 6. The system builds a plan of 10 questions from the review, weak and new pools in the stage's proportions. <br> 7. The system chooses a format for each question (multiple choice, listen, look-alike, build or type). <br> 8. The system stores the session and its plan. <br> 9. The system displays the first question (UC07). |
| **Alternative Flow** | A1. Brand-new learner <br> • The system shows "Nothing to practise yet" and directs the learner to open a topic lesson. |
| **Exception Flow** | E1. No topics uncovered <br> • The server returns 409 `no_topics_uncovered`: "Open a topic lesson first. "All topics" mixes the topics you have uncovered." <br> • The mixed-session button stays locked. <br> E2. Server or network failure <br> • The system shows "Could not start a session." |

## Use Case 5: Start Topic-Focused Session

| | |
|---|---|
| **Use Case** | Start Topic-Focused Session (includes Build Session Plan) |
| **Description** | Starts a session restricted to one topic the learner chooses. The adaptive strategy still selects the questions within that topic, and the topic's prerequisites are waived because the choice is explicit. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner is signed in and onboarded. <br> 2. The chosen topic exists in the question bank. |
| **Post-condition** | 1. A session record exists with the focus topic and a stored plan. <br> 2. The first question of that topic is displayed. |
| **Standard Process** | 1. The learner selects a topic from Practice or from the Topics page. <br> 2. The system checks whether the learner has seen the topic's lesson. <br> 3. If the lesson has been seen, the system builds a plan limited to that topic (steps 4–8 of UC04). <br> 4. The system displays the first question. |
| **Alternative Flow** | A1. First visit to the topic <br> • At step 2 the lesson has not been seen; the system runs UC06 first, then continues from step 3. |
| **Exception Flow** | E1. Topic does not exist <br> • The server returns 404 "topic not found". <br> E2. Server or network failure <br> • The system shows "Could not start a session." |

## Use Case 6: View Topic Lesson

| | |
|---|---|
| **Use Case** | View Topic Lesson (extends Start Topic-Focused Session) |
| **Description** | Shows a short teaching lesson for a topic before its first exercises. Finishing the lesson marks the topic as uncovered, which makes it available to mixed sessions. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner is signed in. <br> 2. The topic has a lesson and is not yet uncovered, or the learner chose to replay it. |
| **Post-condition** | 1. If the lesson was finished, the topic is added to the learner's uncovered topics. <br> 2. The focused session starts (UC05), unless the learner closed the lesson. |
| **Standard Process** | 1. The system loads the lesson (`GET /practice/topics/:skillId/intro`). <br> 2. The system displays the lesson content. <br> 3. The learner reads the lesson to its last card. <br> 4. The system records that the lesson was seen (`POST …/intro-seen`), adding the topic to the learner's uncovered topics. <br> 5. The system starts the focused session. |
| **Alternative Flow** | A1. Skip the lesson: at step 3 the learner selects "Skip"; the system starts the session **without recording the lesson**. The topic becomes uncovered once the learner has practised it. <br> A2. Close the lesson: the learner selects the X; nothing is recorded and no session starts. <br> A3. Replay: the learner reopens a lesson already seen; recording it again changes nothing. <br> A4. Topic has no lesson: the system starts the session directly. |
| **Exception Flow** | E1. Lesson cannot be loaded <br> • The system shows "Could not load the lesson." <br> E2. Topic does not exist <br> • The server returns 404 "topic not found". <br> E3. Recording the lesson fails <br> • The session still starts; the topic stays new until it is practised. |

## Use Case 7: Answer Question

| | |
|---|---|
| **Use Case** | Answer Question (includes Update Memory and Mastery) |
| **Description** | The learner answers the current question. The system grades the answer using correctness and response time, updates the concept's memory record with SM-2 and the skill's mastery with Bayesian Knowledge Tracing, records the attempt, and shows immediate feedback. |
| **Actor** | Learner |
| **Pre-condition** | 1. A session is open and not abandoned. <br> 2. A question is displayed. |
| **Post-condition** | 1. An attempt record stores the user, session, question, skill, concept, the answer given, correctness, response time in milliseconds, quality grade, selection reason and timestamp. <br> 2. The concept's memory record (repetitions, ease factor, interval, due date) is updated. <br> 3. The skill's mastery probability, status and history are updated. <br> 4. Feedback is displayed. |
| **Standard Process** | 1. The system displays the question and starts timing from when it renders. <br> 2. The learner selects or types an answer. <br> 3. The client sends the answer and the response time (`POST /practice/sessions/:id/answers`). <br> 4. The server checks the answer; for typed answers, accepted spelling variants count as correct. <br> 5. The server grades quality from correctness and response time against the format's fast and slow thresholds. <br> 6. The server updates the memory record with SM-2. <br> 7. The server updates mastery with BKT and reclassifies the skill (not started, weak, developing or mastered). <br> 8. The server stores the attempt with the reason from the session plan. <br> 9. The system shows whether the answer was correct, the correct answer, the explanation, and when the item will be reviewed next. <br> 10. The learner selects "Next question →". |
| **Alternative Flow** | A1. Last question: at step 10 the button reads "Finish session" and leads to UC08. <br> A2. Near-miss typed answer: when a typed answer is wrong but close, the feedback marks it as close. <br> A3. Leave mid-session: the learner navigates away; the system asks "Leave this session?" and the session stays open for UC10. |
| **Exception Flow** | E1. Session discarded <br> • The server returns 409 `session_abandoned`: "This session was discarded. Start a new one from Practice." <br> E2. Session belongs to another user <br> • The server returns 403 "not your session". <br> E3. Question or session not found <br> • The server returns 404 "question not found" or "session not found". <br> E4. Network or server failure <br> • The system shows "Could not submit your answer." |

## Use Case 8: Finish Session and View Summary

| | |
|---|---|
| **Use Case** | Finish Session and View Summary |
| **Description** | Ends the session, stores its summary and shows the learner how it went and what they missed. |
| **Actor** | Learner |
| **Pre-condition** | 1. A session is open and not abandoned. |
| **Post-condition** | 1. The session stores its end time, number answered, number correct, accuracy and average response time. <br> 2. The summary screen is displayed. |
| **Standard Process** | 1. After the last question, the learner selects "Finish session". <br> 2. The system sends `POST /practice/sessions/:id/finish`. <br> 3. The server computes the summary from the session's attempts and stores it. <br> 4. The system shows "Session complete" with a heading ("Strong session" or "Progress made"), the score and the missed items. <br> 5. The learner selects "Practise again" or returns Home. |
| **Alternative Flow** | A1. Session had misses: the summary lists them ("One to take again." or "N to take again.") and offers UC09. <br> A2. No answers: the heading reads "No answers yet". |
| **Exception Flow** | E1. Session discarded: the server returns 409 `session_abandoned`. <br> E2. Network or server failure: the system shows "Could not finish the session." |

## Use Case 9: Redo Missed Questions

| | |
|---|---|
| **Use Case** | Redo Missed Questions (extends Finish Session and View Summary) |
| **Description** | Replays the questions the learner got wrong in a finished session, in their original order. |
| **Actor** | Learner |
| **Pre-condition** | 1. The source session is finished. <br> 2. The source session has at least one wrong answer. <br> 3. The source session is not itself a redo. |
| **Post-condition** | 1. A new session with strategy `redo` exists, containing the missed questions. <br> 2. Answers in the redo update memory and mastery like any other answer (UC07). |
| **Standard Process** | 1. On the summary, the learner selects "Redo the one you missed →" (or the plural form). <br> 2. The system creates a redo session from the source session's misses. <br> 3. The system displays the first missed question. <br> 4. The learner answers each question (UC07). <br> 5. The summary reads "Second look complete". |
| **Alternative Flow** | None. |
| **Exception Flow** | E1. Source session unfinished: 409 "Finish the session before redoing its misses." <br> E2. Source session discarded: 409 "That session was discarded. Nothing to redo." <br> E3. Redo of a redo: 409 "A redo cannot be redone. Practise again instead." <br> E4. No misses: 409 "Nothing was missed in that session." <br> E5. Not the learner's session: 403 "not your session". <br> E6. Failure: the system shows "Could not start the redo." |

## Use Case 10: Resume or Discard Unfinished Session

| | |
|---|---|
| **Use Case** | Resume or Discard Unfinished Session |
| **Description** | When the learner returns to Practice with a session still open, the system offers to resume it at the first unanswered question or to discard it. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner has an open session (`GET /practice/sessions/active` returns one). |
| **Post-condition** | 1. Resumed: the session continues from its first unanswered question. <br> 2. Discarded: a session with no answers is deleted; a session with answers is marked abandoned and its answers are kept as mastery data. |
| **Standard Process** | 1. The learner opens Practice. <br> 2. The system shows a "What to do next" card for the open session. <br> 3. The learner selects "Resume session →". <br> 4. The system displays the first unanswered question. |
| **Alternative Flow** | A1. All questions already answered: the button reads "See summary →" and the system finishes the session (UC08). <br> A2. Discard: the learner selects discard; the system asks "Discard this session?"; the learner confirms "Discard session"; the system calls `POST …/abandon`. |
| **Exception Flow** | E1. Session already finished: 409 "This session is already finished." <br> E2. Failure: the system shows "Could not discard the session." |

## Use Case 11: View Home Dashboard

| | |
|---|---|
| **Use Case** | View Home Dashboard (includes Generate AI Learning Insight) |
| **Description** | Shows the learner where they stand on four cards (Memory, Topics, Accuracy, Consistency), each with a status word and a plain-language sentence, plus today's plan, the coach note and the AI learning insight. |
| **Actor** | 1. Learner <br> 2. AI Service (external) |
| **Pre-condition** | 1. The learner is signed in and onboarded. |
| **Post-condition** | 1. The dashboard is displayed. <br> 2. The day's insight is cached so later visits do not call the AI service again. |
| **Standard Process** | 1. The learner opens Home. <br> 2. The system loads the profile, the four verdicts, the summary, today's plan, the coach note, accuracy and topics (`GET /me`, `/dashboard/verdicts`, `/summary`, `/today`, `/coach`, `/accuracy`, `/practice/topics`) in parallel. <br> 3. Separately, so the page never waits for it, the system requests the insight (`GET /dashboard/insight`) and builds a summary of the learner's recent behaviour, including the pillars that need attention. <br> 4. The system asks the AI service for a short insight. <br> 5. The system displays the four cards, each linking to its progress page (UC12–UC15), today's plan, the coach note and the insight. |
| **Alternative Flow** | A1. New learner with no answers: at step 4 the system uses the template insight and does not call the AI service. <br> A2. Insight already generated today: the cached insight is shown. <br> A3. The coach note was already written today: the stored note is shown. |
| **Exception Flow** | E1. AI service unavailable, not configured, or returns unusable text <br> • The system uses the deterministic template insight instead; the page still loads, and the AI is tried again on the next visit. <br> E2. Home data cannot be loaded <br> • The system shows "Could not load your home." |

## Use Case 12: View Memory and Retention

| | |
|---|---|
| **Use Case** | View Memory and Retention |
| **Description** | Shows how well each item is currently held (strong, fading, at risk) and what each item needs: now (due today, or missed twice), soon (due within a few days) or nothing yet (strong), with an estimated recall percentage for each. It also projects recall for the five weakest items over the next 14 days if they are not reviewed. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner is signed in. |
| **Post-condition** | 1. The Memory page is displayed. No data changes. |
| **Standard Process** | 1. The learner opens Memory from Home or the navigation. <br> 2. The system loads the memory page, the verdicts and the summary (`GET /dashboard/memory`, `/verdicts`, `/summary`). <br> 3. The server estimates each concept's current recall from its last review and interval, and places it in the Now, Soon or Strong group. <br> 4. The system displays the Memory verdict card with the health readout (items kept out of items seen; strong, fading, at risk) and the item groups. <br> 5. Alongside, the system loads the projection (`GET /dashboard/projection`) and displays the "If you stop reviewing" card: a sentence, a chart of recall now and at 1, 3, 7 and 14 days against the 50% forgotten line, and one row per item saying when it slips. <br> 6. The learner selects an item to open its card, or opens the full table. |
| **Alternative Flow** | A1. No items reviewed yet: the page shows "Nothing here yet" with "Start practising →". <br> A2. Enough on-time and late reviews exist: the page also shows the on-time versus late comparison. <br> A3. Every projected item is already at 0%: the card shows the sentence and the rows without the chart. |
| **Exception Flow** | E1. Data cannot be loaded: the system shows "Could not load your memory page." <br> E2. Projection cannot be loaded: the card is left out; the rest of the page still loads. |

## Use Case 13: View Topics and Topic Detail

| | |
|---|---|
| **Use Case** | View Topics and Topic Detail |
| **Description** | Lists every topic with its mastery status (not started, weak, developing, mastered) and lets the learner open one topic's detail and practise it. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner is signed in. |
| **Post-condition** | 1. The Topics page or Topic Detail page is displayed. |
| **Standard Process** | 1. The learner opens Topics. <br> 2. The system loads the topics and verdicts (`GET /practice/topics`, `/dashboard/verdicts`). <br> 3. The system displays all topics with their mastery status. <br> 4. The learner selects a topic. <br> 5. The system opens `/progress/topics/:skillId` and loads the topic's items (`GET /dashboard/items`) and any open session. <br> 6. The system displays the topic's mastery and items. <br> 7. The learner may start a focused session on it (UC05). |
| **Alternative Flow** | A1. Topic not started: the detail shows no history and offers to start the topic. <br> A2. A session is already open: the system offers to resume it instead of starting a new one (UC10). |
| **Exception Flow** | E1. Topics cannot be loaded: "Could not load your topics." <br> E2. Unknown topic in the address: "That topic doesn't exist." <br> E3. Items cannot be loaded: "Could not load the items in this topic." |

## Use Case 14: View Accuracy

| | |
|---|---|
| **Use Case** | View Accuracy |
| **Description** | Shows overall accuracy, accuracy over time, response time, and the skills and question formats with the most wrong answers. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner is signed in. |
| **Post-condition** | 1. The Accuracy page is displayed. |
| **Standard Process** | 1. The learner opens Accuracy. <br> 2. The system loads `GET /dashboard/accuracy`. <br> 3. The system displays the trend chart, the weakest skills and the response-time figures, each with a plain-language sentence. <br> 4. The learner selects a skill to open its detail. |
| **Alternative Flow** | A1. No answers yet: an empty state is shown. |
| **Exception Flow** | E1. Data cannot be loaded: "Could not load this page." |

## Use Case 15: View Learning Habits

| | |
|---|---|
| **Use Case** | View Learning Habits |
| **Description** | Shows the learner's practice consistency as a calendar of active days and streaks, and what they did on a chosen day. |
| **Actor** | Learner |
| **Pre-condition** | 1. The learner is signed in. |
| **Post-condition** | 1. The Habits page is displayed. |
| **Standard Process** | 1. The learner opens Habits. <br> 2. The system loads the calendar (`GET /dashboard/habits/calendar`). <br> 3. The system displays active days, the current streak and progress against the daily goal. <br> 4. The learner selects a day. <br> 5. The system loads that day (`GET /dashboard/habits/day/:date`) and shows its sessions and answers. |
| **Alternative Flow** | A1. No activity on the selected day: the day view shows nothing was practised. |
| **Exception Flow** | E1. Calendar cannot be loaded: "Could not load this page." <br> E2. Malformed date: the server returns 400 "date must be YYYY-MM-DD." |

## Use Case 16: Manage Profile

| | |
|---|---|
| **Use Case** | Manage Profile |
| **Description** | Allows a user to view their profile and change their display name, replay the intro, and open the Terms and Privacy Policy. |
| **Actor** | Registered User (Learner or Educator) |
| **Pre-condition** | 1. The user is signed in. |
| **Post-condition** | 1. The updated display name is saved. |
| **Standard Process** | 1. The user opens Profile ("Your profile"). <br> 2. The system displays the current display name. <br> 3. The user edits the name. <br> 4. The user selects "Save changes". <br> 5. The system sends `PATCH /me`. <br> 6. The system shows that the change was saved. |
| **Alternative Flow** | A1. Replay intro (learners only): the user replays the welcome tour; the Terms acceptance is not asked again. |
| **Exception Flow** | E1. Name longer than 80 characters: the server returns a validation error. <br> E2. Educator attempts to change their class code: 403 "educators cannot change their class code here". <br> E3. Failure: the system shows "Could not save." |

## Use Case 17: Export Own Answers (CSV)

| | |
|---|---|
| **Use Case** | Export Own Answers (CSV) |
| **Description** | Lets a user download every answer they have given as a CSV file. |
| **Actor** | Registered User |
| **Pre-condition** | 1. The user is signed in. |
| **Post-condition** | 1. A CSV file is downloaded. No data changes. |
| **Standard Process** | 1. The user opens Profile, section "Your data". <br> 2. The user selects "Download my answers (CSV)". <br> 3. The system requests `GET /export/attempts.csv`. <br> 4. The server returns the user's attempts with a file name in `Content-Disposition`. <br> 5. The browser saves the file. |
| **Alternative Flow** | A1. No answers yet: the file contains only the header row. |
| **Exception Flow** | E1. Not signed in: 401 "Sign in required." |

## Use Case 18: Sign Out

| | |
|---|---|
| **Use Case** | Sign Out |
| **Description** | Ends the user's session. |
| **Actor** | 1. Registered User <br> 2. Clerk (external) |
| **Pre-condition** | 1. The user is signed in. |
| **Post-condition** | 1. The Clerk session is ended. <br> 2. The user is on the sign-in page. |
| **Standard Process** | 1. The user opens the account menu in the top bar. <br> 2. The user selects "Sign out". <br> 3. Clerk ends the session. <br> 4. The system redirects to `/sign-in`. |
| **Alternative Flow** | A1. Sign out from the welcome screen (UC03, A3). |
| **Exception Flow** | None. |

## Use Case 19: View Class Overview

| | |
|---|---|
| **Use Case** | View Class Overview |
| **Description** | Shows an Educator their class through the same four pillars learners see (Memory, Topics, Accuracy, Consistency), computed across the class for a chosen period and learner segment, with a comparison against the previous period of the same length and a per-learner table identified by pseudonym only. |
| **Actor** | Educator |
| **Pre-condition** | 1. The user is signed in with role `educator`. <br> 2. A class code is assigned to the educator (UC23). |
| **Post-condition** | 1. The class review is displayed. No names or email addresses are sent to the page. |
| **Standard Process** | 1. The educator selects "Educator" in the navigation. <br> 2. The system loads `GET /educator/classes/:code/overview` with the default period (4 weeks) and segment (Everyone). <br> 3. The server aggregates the class's attempts, memory and mastery within the window and the previous window. <br> 4. The system displays the four pillar cards, each with its status and denominator. <br> 5. The educator selects a card to jump to its analysis section. <br> 6. The educator changes the period (1 week, 4 weeks, Term) or the segment; the system reloads all sections. <br> 7. The system displays the per-learner table. |
| **Alternative Flow** | A1. Small segment: when a segment has fewer than five learners, the page marks the figures as descriptive only. <br> A2. Empty segment: "No learners match this segment." |
| **Exception Flow** | E1. No class assigned: "No class is linked to your account yet. Ask an admin to set one." <br> E2. Learner opens the educator API: 403 "Requires educator role." <br> E3. Another class's code: 403 "not your class". <br> E4. Invalid period or segment: the server falls back to 4 weeks and Everyone. <br> E5. Failure: "Could not load class <code>." |

## Use Case 20: View Learner Detail

| | |
|---|---|
| **Use Case** | View Learner Detail (extends View Class Overview) |
| **Description** | Opens one learner's analysis from the class table: a plain-language summary, the four pillar cards for that learner, their topics with the questions they missed, and memory, accuracy and consistency detail. |
| **Actor** | Educator |
| **Pre-condition** | 1. UC19 is displayed. <br> 2. The learner belongs to the educator's class. |
| **Post-condition** | 1. The learner detail is displayed under a pseudonym. No data changes. |
| **Standard Process** | 1. The educator selects a row in the learner table. <br> 2. The system requests `GET /educator/classes/:code/learners/:pseudonym`. <br> 3. The server resolves the pseudonym inside the educator's own class. <br> 4. The system displays the summary sentence and the four cards. <br> 5. The educator expands a topic to see the questions missed and how often. <br> 6. The educator selects the back link to return to the class. |
| **Alternative Flow** | A1. No wrong answers in a topic: "No wrong answers here in this window." <br> A2. No topics started: "No topics started yet." |
| **Exception Flow** | E1. Pseudonym not in the class: 404 "learner not in this class". <br> E2. Failure: "Could not read <pseudonym>." |

## Use Case 21: Export Class Answers (CSV)

| | |
|---|---|
| **Use Case** | Export Class Answers (CSV) |
| **Description** | Lets an Educator download all answers from their class as a CSV file for analysis. |
| **Actor** | Educator |
| **Pre-condition** | 1. The user is signed in with role `educator` and has a class assigned. |
| **Post-condition** | 1. A CSV file named after the class is downloaded. |
| **Standard Process** | 1. On the class overview, the educator selects "Download class answers (CSV)". <br> 2. The system requests `GET /export/classes/:code/attempts.csv`. <br> 3. The server checks that the code matches the educator's class. <br> 4. The server returns the CSV. <br> 5. The browser saves the file. |
| **Alternative Flow** | None. |
| **Exception Flow** | E1. Learner account: 403 "Requires educator role." <br> E2. Another class: 403 "not your class". |

---

# Administration use cases (command line)

These use cases have no user interface. The System Administrator runs them from a terminal against the deployed database (locally or through `railway run`). The graphical administration interface was excluded from scope (see 6.2 and 6.3).

## Use Case 22: Seed Question Bank and Topics

| | |
|---|---|
| **Use Case** | Seed Question Bank and Topics |
| **Description** | Loads the topics (skills), their lessons, BKT parameters and questions from the content files into the database. |
| **Actor** | System Administrator |
| **Pre-condition** | 1. The database connection string is configured. |
| **Post-condition** | 1. All skills and questions exist in the database. Existing records are updated, not duplicated, and no learner data is deleted. |
| **Standard Process** | 1. The administrator runs `npm run seed --workspace server`. <br> 2. The script validates each content file against its schema and fills defaults (type, difficulty, BKT). <br> 3. The script upserts every skill and question. <br> 4. The script prints "Seeded N skills and M questions." |
| **Alternative Flow** | A1. Re-run after a content change: only changed records are updated. |
| **Exception Flow** | E1. Invalid content file: validation fails and the script stops before writing. <br> E2. Database unreachable: the script exits with a connection error. |

## Use Case 23: Assign Educator Role and Class

| | |
|---|---|
| **Use Case** | Assign Educator Role and Class |
| **Description** | Gives an existing account the Educator role and the class it may read, or returns it to the Learner role. This is the only way an account becomes an Educator. |
| **Actor** | System Administrator |
| **Pre-condition** | 1. The account has signed in at least once, so its user record exists. |
| **Post-condition** | 1. The account's role is `educator` and its class code is set, or the role is `learner` and the class code is cleared. |
| **Standard Process** | 1. The administrator runs `npm run make-educator --workspace server -- <email> <CLASSCODE>`. <br> 2. The script validates the class code. <br> 3. The script finds the user by email and updates the role and class code. <br> 4. The educator signs in and sees the "Educator" link. |
| **Alternative Flow** | A1. Demote: `… -- <email> --learner` returns the account to the Learner role. |
| **Exception Flow** | E1. Missing arguments: "usage: make-educator <email> <CLASSCODE> \| make-educator <email> --learner". <br> E2. Invalid code: "class code: letters, digits and dashes only, max 24". <br> E3. No account with that email: the script reports the user was not found. |

## Use Case 24: Generate Demo Class

| | |
|---|---|
| **Use Case** | Generate Demo Class |
| **Description** | Creates a class of simulated learners with realistic practice history, so the educator pages can be demonstrated without real student data. |
| **Actor** | System Administrator |
| **Pre-condition** | 1. The question bank is seeded (UC22). |
| **Post-condition** | 1. The demo learners and their sessions, attempts, memory and mastery records exist in the chosen class. Previous demo learners of that class are replaced. |
| **Standard Process** | 1. The administrator runs `npm run seed:demo --workspace server -- --class DEMO --learners 8 --days 21`. <br> 2. The script removes the previous demo learners of that class and everything they own. <br> 3. The script generates the learners and their history up to today. <br> 4. The administrator assigns an educator to the class (UC23). |
| **Alternative Flow** | A1. Defaults: without options, the class is `DEMO`, 8 learners, 21 days. |
| **Exception Flow** | E1. "--learners must be 1-50". <br> E2. "--days must be 1-90". |

## Use Case 25: Run Adaptive vs Static Simulation

| | |
|---|---|
| **Use Case** | Run Adaptive vs Static Simulation |
| **Description** | Runs simulated learners through the adaptive strategy and the static baseline under identical conditions and writes the result tables and figures used to evaluate Objective 1.4.6. |
| **Actor** | System Administrator |
| **Pre-condition** | 1. The server code is built. No database is required. |
| **Post-condition** | 1. Summary, per-learner, mastery and recall-curve CSV files and text tables are written to `docs/results/`. <br> 2. Figures are written to `docs/results/figures/`. |
| **Standard Process** | 1. The administrator runs `npm run simulate --workspace server`. <br> 2. The tool runs 100 learners × 2 strategies × 30 sessions with paired seeds. <br> 3. The tool computes the comparison statistics and prints the table. <br> 4. The tool writes the output files. <br> 5. The administrator runs `npm run figures --workspace server` to produce the charts. |
| **Alternative Flow** | A1. Sensitivity sweep: `-- --sensitivity` repeats the run with session sizes 5 and 20 and with fast and slow forgetters. <br> A2. Custom run: `--learners`, `--sessions`, `--session-size`, `--seed`, `--profile`. |
| **Exception Flow** | E1. Invalid option: the tool exits with a usage error. |

## Use Case 26: Back Up, Restore or Delete Learner Data

| | |
|---|---|
| **Use Case** | Back Up, Restore or Delete Learner Data |
| **Description** | Protects learner data and honours deletion requests under PDPA, following the documented procedures in `docs/DEPLOYMENT.md` §7 and §8. |
| **Actor** | System Administrator |
| **Pre-condition** | 1. The administrator has database access. <br> 2. For deletion, a verified request from the learner. |
| **Post-condition** | 1. Backup: a database dump exists. <br> 2. Restore: the database matches the dump. <br> 3. Deletion: the learner's user record and all records they own (attempts, sessions, memories, knowledge coverage, question exposures, coach notes) are removed, and the per-collection deletion counts are kept with the request record. |
| **Standard Process** | 1. The administrator follows the backup, restore or deletion procedure in the runbook. <br> 2. For deletion, the administrator runs the deletion script with the learner's email address. <br> 3. The script deletes the learner's records collection by collection and prints each count. <br> 4. The administrator deletes the learner's sign-in account in the Clerk dashboard. <br> 5. The administrator verifies the outcome. |
| **Alternative Flow** | None. |
| **Exception Flow** | E1. No account for the email: the script stops with "no account for <email>"; nothing is deleted. <br> E2. Database unreachable: the procedure stops; nothing is changed. |
