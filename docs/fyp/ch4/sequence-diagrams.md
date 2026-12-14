# 4.2.4 Sequence Diagrams

The sequence diagrams show how each use case is realised across the components of
the implemented system. They are drawn as UML sequence diagrams, read from top
to bottom, with the lifelines arranged from left to right: the human actor, the
React client, and then the server-side participants involved in that flow
(Express routes, the relevant service, the adaptive engine where it participates,
and the MongoDB Atlas database). Clerk and OpenRouter appear as external
services only in the diagrams that call them. Solid arrows are requests or
method calls, dashed arrows are responses, and the `ref` frames import the shared
authentication exchange specified in UC02 rather than repeating it on every
diagram. The error branches that terminate a flow, and the alternative paths that
change its outcome, are drawn as `alt` fragments with the returned status or
documented message, so that each diagram can be read alongside the use case
specification and the activity diagram for the same case.

The sources are the PlantUML files in `docs/fyp/ch4/sequence/`
(`UC01-register-account.puml` through `UC21-export-class-answers.puml`), rendered
with the same script and style file as the activity diagrams. The PNG files in
`diagrams/sequence/` are embedded below. Figure numbering continues from the
activity diagrams in 4.2.3, so the twenty-one figures in this section are
numbered 4.2.22 to 4.2.42; they should be renumbered at assembly if a
different figure sequence is used.

![Figure 4.2.22 — UC01 Register Account.](../../../diagrams/sequence/UC01-register-account.png){width=12.6cm height=16cm}

The visitor opens `/sign-up` in the React client, which renders Clerk's sign-up
component. An `alt` fragment separates the email path, where password checks and
one-time-code checks are each drawn as a loop until accepted, from the Google
path, where Clerk performs OAuth with Google. Clerk creates the account and
starts the session, and the client obtains the session token with `getToken()`
and sends it as a Bearer token in `GET /api/v1/me`. The API verifies the token
with `clerkMiddleware()` and, where the token claims omit the email or name,
reads them from Clerk with `users.getUser()`. The first request finds no user
record, so the API inserts one with role `learner` and returns the profile with
`onboardedAt: null`; the client redirects to `/welcome` (UC03).

![Figure 4.2.23 — UC02 Sign In.](../../../diagrams/sequence/UC02-sign-in.png){width=13.7cm height=16cm}

An unauthenticated visit is redirected to `/sign-in`, where Clerk presents the
sign-in form. A loop repeats the credential exchange until Clerk starts a
session, after which a shared `group` fragment shows the authentication exchange
used by every later API call: the client obtains a token, the API verifies it
with `clerkMiddleware()`, returns 401 "Sign in required." for a missing or
invalid token, and otherwise attaches `req.authContext = { userId, role }` after
reading the user record. The API then returns the profile, and the client makes
three-way decision: an unonboarded user or outdated Terms acceptance goes to
UC03, an educator receives Home with the "Educator" link, and a learner receives
Home.

![Figure 4.2.24 — UC03 Complete First-Run Onboarding.](../../../diagrams/sequence/UC03-complete-onboarding.png){width=14cm height=15.8cm}

After the shared authentication reference, the onboarding gate requests the
profile with `GET /me`. Three alternatives follow. A load failure is shown to the
learner as "Could not load your account.". An existing user whose Terms are
outdated is sent to `/accept-terms`, ticks the box and posts
`{ acceptTerms: true }`. A first-run learner passes through the three welcome
screens, where the Terms box is enforced in the client, and posts the daily goal,
display name and acceptance together. The API then re-reads the user, rejects a
missing acceptance with 400 `terms_required`, and otherwise updates the profile
with `onboardedAt`, `dailyGoal`, `displayName`, `termsAcceptedAt` and the current
`termsVersion`. The client caches the updated profile and navigates to Home.

![Figure 4.2.25 — UC04 Start Adaptive Practice Session.](../../../diagrams/sequence/UC04-start-adaptive-session.png){width=14cm height=14.8cm}

After authentication, the client posts `{ strategy: "adaptive" }` to
`/practice/sessions` and the route calls `createSession`. A parallel fragment
loads three inputs: `buildSnapshot` (skills, memories, knowledge coverage,
attempt counts, the last two sessions and question exposures), the whole
question bank, and the user record carrying `uncoveredSkillIds`. If no topic is
uncovered, the service raises `no_topics_uncovered` and the API returns 409; the
mixed-session card remains locked. Otherwise the build partition calls the
adaptive engine to fill ten slots from the review, weak and new pools by stage,
to choose a format for each question and to determine the stage. Any open
session is deleted if it had no answers or marked abandoned if it had answers;
the new session and its plan are stored, exposures are recorded, and the client
receives 201 with the first question.

![Figure 4.2.26 — UC05 Start Topic-Focused Session.](../../../diagrams/sequence/UC05-start-focused-session.png){width=14cm height=13cm}

The learner selects a topic, and the client first requests `/practice/topics` so
that the list, its status, its uncovered flag and the presence of a lesson are
known. If the topic is new and has a lesson, the flow references UC06. The
client then posts `{ strategy: "adaptive", focusSkillId }`, and the service loads
the snapshot, bank and user in the same way as UC04. If no question carries the
requested skill, a `NotFoundError` is mapped to 404 "topic not found". Otherwise
the plan is built with the scope restricted to that topic and its prerequisites
waived; formats and stage are chosen by the same engine calls. Open sessions are
closed, the focused session is inserted and its exposures recorded, and the
first question of the topic is returned to the client.

![Figure 4.2.27 — UC06 View Topic Lesson.](../../../diagrams/sequence/UC06-view-topic-lesson.png){width=14cm height=15.5cm}

After authentication the client requests the lesson for a skill. An unknown
skill produces a `NotFoundError` and 404 "topic not found"; a skill with no
lesson returns `{ intro: null }`, upon which the client starts the focused
session directly. A valid lesson is returned as `{ name, intro }` and displayed
as cards. Three alternatives follow: Finish sends
`POST /practice/topics/:skillId/intro-seen`, which adds the skill to
`uncoveredSkillIds` and returns the new count, after which the focused session
starts even if that write failed; Skip starts the focused session without
recording anything; Close leaves for Practice with nothing recorded. The
diagram therefore separates the lesson record from the start of the session.

![Figure 4.2.28 — UC07 Answer Question.](../../../diagrams/sequence/UC07-answer-question.png){width=14cm height=13.6cm}

The client renders the question, starts the timer, and computes `responseTimeMs`
when the learner answers. The answer is submitted to the session's answer
endpoint. After validation the service reads the question and session and
applies four guards: 404 for a missing session, 403 when the session belongs to
another user, 409 `session_abandoned` for a discarded session, and 404 for an
unknown question. For a valid attempt the engine checks the answer, accepting
spelling variants for typed responses, and grades it from correctness and
response time into a quality from 0 to 5. Within the update partition SM-2
updates the concept's memory record and BKT updates the skill's mastery and
status; both are written with upserts before the attempt is inserted with its
selection reason. The response carries correctness, the answer, the explanation,
a `close` hint and the adapted gap and due date.

![Figure 4.2.29 — UC08 Finish Session and View Summary.](../../../diagrams/sequence/UC08-finish-session.png){width=14cm height=12cm}

The learner selects "Finish session" and the client posts to the finish endpoint.
The service reads the session and returns 404 when it is missing or not the
learner's, 403 for another learner, and 409 `session_abandoned` when the session
was discarded. Otherwise it reads the user's attempts, computes the answered
count, correct count and mean response time for this session, stores `endedAt`
and the summary, and loads question and skill labels to build the engine summary
of missed items and scheduler changes. The API returns the summary and the
client clears the resume card. A session with no answers shows "No answers yet";
otherwise the summary shows the verdict and score, and any misses are listed with
the redo action (UC09). A network failure shows "Could not finish the session.".

![Figure 4.2.30 — UC09 Redo Missed Questions.](../../../diagrams/sequence/UC09-redo-missed.png){width=14cm height=13.6cm}

The redo is requested by posting `{ redoOf: sourceSessionId }`, and the service
enters `createRedoSession`. The source session is read and guarded in sequence:
404 when it does not exist, 403 when it belongs to another learner, 409 when it
was discarded, 409 "Finish the session before redoing its misses." when it is not
finished, and 409 "A redo cannot be redone. Practise again instead." when the
strategy is already `redo`. The attempts are then read and the redo plan is
formed from the wrong answers in their original order; if there are none, 409
"Nothing was missed in that session." is returned. Otherwise open sessions are
closed and a session with strategy `redo` is inserted. The diagram then loops
through UC07 for each missed question and finishes through UC08, ending with
"Second look complete"; a start failure shows "Could not start the redo.".

![Figure 4.2.31 — UC10 Resume or Discard Unfinished Session.](../../../diagrams/sequence/UC10-resume-or-discard.png){width=13.3cm height=16cm}

Opening Practice triggers `GET /practice/sessions/active`. The service finds the
open session within its time-to-live, loads the questions, skills and attempts,
and counts answered questions as planned questions with a first attempt. When no
open session exists, or it has no answers, `session: null` returns and the client
shows the normal mixed-session card (UC04). Otherwise the active session is
returned and the "What to do next" card appears. Resume with every question
answered offers "See summary" and finishes through UC08; otherwise it reopens the
question at the current index (UC07). Discard asks for confirmation, posts to the
abandon endpoint and returns 409 "This session is already finished." when the
session has ended. A session with answers is marked abandoned, one without
answers is deleted, and the client returns to the mixed-session card.

![Figure 4.2.32 — UC11 View Home Dashboard.](../../../diagrams/sequence/UC11-view-home-dashboard.png){width=14cm height=12.3cm}

Home is loaded by a parallel fragment. The main branch issues seven requests
(`/me`, `/dashboard/verdicts`, `/summary`, `/today`, `/coach`, `/accuracy` and
`/practice/topics`), which the dashboard services answer from attempts, sessions,
memories, knowledge coverage, questions, skills and users. Today's coach note is
read or, if absent, built by the rule-based `buildCoachNote` and cached in
`coachnotes`. The second branch generates the written insight: a cached insight
is returned when present, otherwise the service builds the input and template
and, only when an OpenRouter key is configured and the learner has answers,
calls the external chat-completions endpoint. A usable reply is labelled
`source = "ai"` and cached for the day; an error, timeout or unusable text keeps
the template and does not cache it, so the call is retried. The main data failing
shows "Could not load your home.".

![Figure 4.2.33 — UC12 View Memory and Retention.](../../../diagrams/sequence/UC12-view-memory.png){width=14cm height=12cm}

Memory loads three endpoints together, and the memory service reads the
questions, skills, memories, attempts, knowledge coverage and snapshot. For each
concept it computes recall from the interval and last review date and assigns
the item to the now, soon or strong group; it also computes the on-time versus
late comparison when enough reviews exist. The page shows the verdict, health
readout and groups, or "Nothing here yet" with "Start practising" when the list is
empty; a failed request shows "Could not load your memory page.". The projection
is then requested separately from `/dashboard/projection`. That service takes the
five weakest concepts and computes recall at 0, 1, 3, 7 and 14 days and the first
day below 50 per cent, which the page draws as the "If you stop reviewing" card.
Selecting an item opens its card.

![Figure 4.2.34 — UC13 View Topics and Topic Detail.](../../../diagrams/sequence/UC13-view-topics.png){width=14cm height=12.2cm}

The Topics page requests the topic list and verdicts, and the services derive
each topic's status, mastery percentage and due count from the snapshot, skills,
questions, users and attempts. A failure shows "Could not load your topics.";
otherwise the topics are displayed with the four statuses. Selecting a topic
opens the detail route, and an identifier absent from the list produces "That
topic doesn't exist.". For a valid topic the client requests `/dashboard/items`
and the active session, and the services read memories, attempts, questions and
sessions. The page shows mastery, history and items; a failure of the item
request is shown as "Could not load the items in this topic.". Practising starts
a focused session (UC05) or resumes the open session (UC10).

![Figure 4.2.35 — UC14 View Accuracy.](../../../diagrams/sequence/UC14-view-accuracy.png){width=14cm height=10.5cm}

The Accuracy page requests `/dashboard/accuracy`, and the accuracy service reads
the learner's attempts, questions and skills, then the sessions referenced by
those attempts. It derives the accuracy trend over time, the weakest skills and
formats, and the response-time figures. A failed request shows "Could not load
this page."; a learner with no answers sees the empty state. Otherwise the trend
chart, weakest skills and formats, and response-time sentences are displayed.
Selecting a skill opens the corresponding topic detail (UC13). The diagram
records that accuracy is computed from the attempts themselves rather than from
stored daily summaries, which keeps the figure consistent with the item cards
and with the class view.

![Figure 4.2.36 — UC15 View Learning Habits.](../../../diagrams/sequence/UC15-view-habits.png){width=14cm height=11cm}

Habits requests the calendar from `/dashboard/habits/calendar`, passing the
learner's time zone so that days are grouped in the learner's local calendar;
the service reads the attempts and sessions and derives active days, the current
streak and progress against the daily goal. A failed request shows "Could not
load this page.". Selecting a day requests `/dashboard/habits/day/:date`. A date
that does not match `YYYY-MM-DD` is rejected by the route with 400 "date must be
YYYY-MM-DD." before the service is called. A valid date is passed to the habits
service, which reads the attempts, sessions, questions and skills for that day
and returns the day's sessions and topics; the page shows them, or states that
nothing was practised on that day.

![Figure 4.2.37 — UC16 Manage Profile.](../../../diagrams/sequence/UC16-manage-profile.png){width=14cm height=16cm}

Profile opens by reading `GET /me` and showing the display name. Three actions
follow. Editing the name sends `PATCH /me { displayName }`, validated by
`validateBody(UpdateProfileRequest)`: a name over eighty characters returns 400
`validation_error`, and a body containing `classCode` from an educator returns
403 "educators cannot change their class code here". A valid patch updates the
profile and confirms the save; a failed request shows "Could not save.". Replaying
the introduction shows the welcome tour (UC03) without asking for Terms again.
The third action opens the Terms of Service or Privacy Policy. The diagram makes
clear that the profile form cannot be used to change role or class membership.

![Figure 4.2.38 — UC17 Export Own Answers.](../../../diagrams/sequence/UC17-export-own-answers.png){width=14cm height=8.3cm}

The learner selects "Download my answers (CSV)" in Profile, and the client
fetches the export endpoint with the Bearer token. An unauthenticated request
returns 401 "Sign in required.". Otherwise the export service reads the
learner's attempts and the sessions they reference, and builds the CSV text from
a header row and one row per attempt. The API returns `text/csv` with a
`Content-Disposition` file name of the form `my-attempts-<date>.csv`. The client
saves the response as a blob under that name and the browser downloads the file.
The export is scoped by the authenticated user identifier, so the diagram has no
parameter through which another learner's rows could be requested.

![Figure 4.2.39 — UC18 Sign Out.](../../../diagrams/sequence/UC18-sign-out.png){width=14cm height=12.7cm}

The diagram covers the two entry points: from any page the learner opens the
account menu and selects "Sign out", and from the welcome screen the same action
is offered as part of onboarding (UC03). Both call `signOut()` on Clerk, which
ends the session and reports the user as signed out to the React client. The
client redirects to `/sign-in`, a redirect configured on `ClerkProvider`. No API
call is needed because Clerk owns the session lifecycle; the next API request
without a token receives 401 through the shared authentication exchange.

![Figure 4.2.40 — UC19 View Class Overview.](../../../diagrams/sequence/UC19-view-class-overview.png){width=12cm height=16cm}

The educator opens the Educator page and the client reads `classCode` from the
profile. When none is assigned, the page shows "No class is linked to your
account yet. Ask an admin to set one."; otherwise it requests the class overview
with the default period and segment. The route applies `requireRole("educator")`,
returning 403 "Requires educator role." to other roles, and the service receives
both the requested code and the educator's own class code, returning 403 "not
your class" when they differ. Invalid period or segment values are clamped to the
four-week, Everyone defaults. A parallel fragment loads attempts, coverage and
stages, sessions, memories and question metadata; the service then builds the
four pillars and the comparison with the previous window and replaces identities
with one-way pseudonyms. The page labels segments of fewer than five learners as
descriptive only, and changing a filter repeats the same request sequence.

![Figure 4.2.41 — UC20 View Learner Detail.](../../../diagrams/sequence/UC20-view-learner-detail.png){width=14cm height=12cm}

Selecting a learner row requests the learner detail by pseudonym and period. The
route checks the educator role, reads the educator's class code and calls the
service with both the requested code and the educator's own class, returning 403
"not your class" when they differ. The service resolves the pseudonym only among
the learners in that class; a pseudonym that matches no learner in the class
produces 404 "learner not in this class". For a match it reads that learner's
attempts, knowledge coverage, memories, stages, sessions and skills, and computes
the summary sentence, four pillars, and topics with the missed prompts. The page
shows the record and lets the educator expand a topic to see the missed questions
and their counts, or "No wrong answers here in this window.". The back link
returns to the class overview (UC19).

![Figure 4.2.42 — UC21 Export Class Answers.](../../../diagrams/sequence/UC21-export-class-answers.png){width=14cm height=10.2cm}

The educator selects "Download class answers (CSV)" on the class overview, and
the client fetches the export endpoint with the Bearer token. The route applies
`requireRole("educator")` and returns 403 "Requires educator role." to other
roles. It then reads the educator's class code and calls `exportClassAttempts`
with both the requested code and the educator's own code; a mismatch returns 403
"not your class". For the matching class the service reads the class's learners,
their attempts and the referenced sessions, and produces a CSV with anonymised
learner labels in shuffled order. The response is `text/csv` with a
`Content-Disposition` name of the form
`class-<CODE>-attempts-<date>.csv`; the header is exposed so the client can read
the name. The client saves the blob and the browser downloads the file.
