# 4.2.3 Activity Diagrams

The activity diagrams record the flow of work for each of the twenty-one learner
and educator use cases specified in 4.2.2. Each diagram is drawn with UML
activity notation and divided into swimlanes so that the responsibility for each
step is explicit. The swimlanes name the acting role (Visitor or User, Learner,
Educator), the web application and its API (System), and the external services
the system depends on (Clerk for identity and the AI Service for the written
insight). Rounded rectangles are actions, diamonds are decisions with the
condition written on each outgoing edge, and the loops repeat the steps that can
be retried. The diagrams deliberately show the error branches that return a
documented message or redirect the user, because those branches are part of the
specified behaviour rather than incidental failures.

The diagram sources are the PlantUML files in `docs/fyp/ch4/activity/`
(`UC01-register-account.puml` through `UC21-export-class-answers.puml`), which
share one style file so that the printed figures are consistent. They were
rendered to PNG and SVG in `diagrams/activity/` with
`bash docs/fyp/render-diagrams.sh`; the PNG files are the versions embedded in
this report. Figures are numbered 4.2.1 to 4.2.21 in use case order and should
be renumbered at assembly if the sequence diagrams in 4.2.4 take the next block
of numbers. The administration use cases UC22–UC26 are performed through
command-line scripts and are specified in tables only, so they have no activity
diagrams.

![Figure 4.2.1 — UC01 Register Account.](../../../diagrams/activity/UC01-register-account.png){width=14cm height=11.8cm}

Registration is split across three swimlanes. The Visitor opens the sign-up page
and chooses between Google and an email address with a password. On the email
path the form is repeated while the address is already registered or the
password is too weak, and the one-time code is repeated while the code is
incorrect, with a new code offered on each failure. Google authentication is a
single step in the Clerk lane. Once Clerk creates the account and starts a
session, the first authenticated request reaches the System, which creates the
user record with the role `learner` and redirects the new user to onboarding
(UC03).

![Figure 4.2.2 — UC02 Sign In.](../../../diagrams/activity/UC02-sign-in.png){width=14cm height=13.1cm}

Sign-in begins by redirecting an unauthenticated visitor to `/sign-in`, where
Clerk displays the form. The credential check is a loop: either method can fail
and the form is shown again, and only a valid result starts the session. The
System then loads the profile and makes two decisions. A user who has not
completed onboarding, or whose accepted Terms version is out of date, is sent
to UC03 instead of proceeding. Otherwise the navigation is chosen by role: an
Educator receives the "Educator" link, a Learner receives the learner links,
and both open Home.

![Figure 4.2.3 — UC03 Complete First-Run Onboarding.](../../../diagrams/activity/UC03-complete-onboarding.png){width=14cm height=11.8cm}

The System loads the account first and stops with "Could not load your
account." if it cannot. An existing user whose Terms are outdated is routed to
`/accept-terms`, where the acceptance box must be ticked before the button
becomes enabled. A new learner instead meets the three welcome screens; the
decision on the introduction allows Continue, Skip the intro, or Sign out, and
signing out records nothing. On the final screen the daily goal is chosen and
the Terms box is required in a repeat loop. The flow then sends
`POST /me/onboarding`; the server rejects a request without acceptance with
`terms_required`, and on success records the acceptance date, the Terms version,
the onboarding time, goal and name before opening Home.

![Figure 4.2.4 — UC04 Start Adaptive Practice Session.](../../../diagrams/activity/UC04-start-adaptive-session.png){width=4.7cm height=16cm}

The flow first guards the entry point: a learner with no uncovered topic sees
"Nothing to practise yet" and the mixed-session button is locked. After the
learner selects "Start mixed session", the server repeats the coverage check and
returns 409 `no_topics_uncovered` if it fails. Any unfinished session is then
either marked abandoned, keeping its answers, or deleted when it has no answers.
The partition shows the build of the session plan: memory, mastery and exposure
are loaded, the learner's stage is determined, ten slots are filled from the
due-review, weak-skill and new-content pools in the stage's proportions, a
reason is recorded for every question, and a format is chosen. The stored
session has strategy `adaptive`, and the first question opens UC07.

![Figure 4.2.5 — UC05 Start Topic-Focused Session.](../../../diagrams/activity/UC05-start-focused-session.png){width=6.9cm height=16cm}

A focused session is entered by selecting a topic on Practice or the Topics
page. If the topic's lesson has not been seen, the learner is taken through UC06
first. The request carries `focusSkillId`, and an unknown topic returns 404
"topic not found". Within the build partition the topic's prerequisites are
waived, memory and mastery are loaded only for the topic's items, the
recommended questions are chosen within that topic using the adaptive strategy,
and each question's format is chosen. A failure to store the session shows
"Could not start a session."; otherwise the first question opens UC07.

![Figure 4.2.6 — UC06 View Topic Lesson.](../../../diagrams/activity/UC06-view-topic-lesson.png){width=14cm height=12.4cm}

The lesson is loaded for a topic that has not been uncovered or replayed for one
already seen. The System handles an unknown topic with 404 "topic not found" and
a load failure with "Could not load the lesson.", and skips the lesson entirely
when the topic has none, starting UC05 directly. The learner has three actions.
Finish reads to the last card, records the lesson as seen and adds the topic to
the uncovered set; the diagram notes that a failure to record still permits the
session to start. Skip records nothing, and the topic becomes uncovered once it
is practised. Close leaves without recording anything or starting a session.
Finish and Skip both continue to the focused session (UC05).

![Figure 4.2.7 — UC07 Answer Question.](../../../diagrams/activity/UC07-answer-question.png){width=5cm height=16cm}

The question is displayed and timing starts from render. Leaving asks for
confirmation and keeps the session open for UC10. Otherwise the answer and
response time are submitted, and the server rejects an unknown session or
question (404), another learner's session (403), or a discarded session (409).
The answer is checked with spelling variants accepted for typed responses, and a
quality grade is derived from correctness and response time against the format's
fast and slow thresholds. The partition updates the concept's SM-2 memory record,
updates skill mastery with BKT and reclassifies the skill, after which the
attempt is stored with its selection reason. Feedback shows correctness, the
answer, the explanation and the next review date, marks a typed near miss as
"close", and offers the next question or, after the last one, the finish action
(UC08).

![Figure 4.2.8 — UC08 Finish Session and View Summary.](../../../diagrams/activity/UC08-finish-session.png){width=11.3cm height=16cm}

Finishing is requested after the last question and rejected with 409 if the
session was discarded. The System computes the answered count, correct count,
accuracy and mean response time from the session's attempts, then stores the end
time and summary; a storage failure shows "Could not finish the session.". A
session with no answers shows the heading "No answers yet". A completed session
shows "Session complete" with a verdict and score, lists any missed items with
the singular or plural "to take again" wording, and offers the redo flow (UC09)
when there were misses. The learner then chooses between practising again (UC04)
and returning Home (UC11).

![Figure 4.2.9 — UC09 Redo Missed Questions.](../../../diagrams/activity/UC09-redo-missed.png){width=5.1cm height=16cm}

The redo starts from the summary and names the source session. The System
applies five guards in order: the source must belong to the learner (403), must
be finished (409), must not have been discarded (409), must not itself be a redo
(409 "A redo cannot be redone. Practise again instead."), and must contain at
least one miss (409 "Nothing was missed in that session."). When all pass, a
session with strategy `redo` is created holding the misses in their original
order. The learner answers them through UC07 in a loop, the redo is finished
through UC08, and the summary is titled "Second look complete".

![Figure 4.2.10 — UC10 Resume or Discard Unfinished Session.](../../../diagrams/activity/UC10-resume-or-discard.png){width=14cm height=13cm}

When Practice finds an open session it shows the "What to do next" card. If the
learner resumes, a session whose questions are all answered offers "See summary"
and finishes through UC08, while a partly answered session offers "Resume
session" and reopens at the first unanswered question (UC07). If the learner
discards, confirmation is requested, then `POST .../abandon` is sent; a session
that is already finished returns 409. A session with answers is marked abandoned
with its answers kept as mastery data, while a session with no answers is
deleted. A failed request shows "Could not discard the session."; after either
outcome the page returns to the mixed-session card (UC04).

![Figure 4.2.11 — UC11 View Home Dashboard.](../../../diagrams/activity/UC11-view-home-dashboard.png){width=14cm height=8.8cm}

Home loads the profile, verdicts, summary, today's plan, coach note, accuracy
and topic list, and stops with "Could not load your home." on failure. These
figures produce the Memory, Topics, Accuracy and Consistency cards, the plan and
the coach note. In parallel, a fork generates the written insight: the cached
insight is reused when present for the day; otherwise a summary of recent
behaviour is built and either the AI Service writes the text or, when no key is
configured or the learner has no answers, a template is used. A failed or
unusable AI response also falls back to the template and is not cached, so the
call is retried on the next visit. Selecting a card opens UC12 to UC15.

![Figure 4.2.12 — UC12 View Memory and Retention.](../../../diagrams/activity/UC12-view-memory.png){width=6.6cm height=16cm}

The Memory page loads the memory, verdict and summary data and shows "Could not
load your memory page." if the request fails. A learner with no reviewed items
sees "Nothing here yet" with "Start practising". Otherwise each concept's recall
is estimated from its last review and interval, each item is placed in the Now,
Soon or Strong group, and the verdict and health readout are displayed. The
retention projection is requested separately and does not block the page: when
it loads, the "If you stop reviewing" card shows recall over the next fourteen
days for the five weakest items against the 50 per cent line; when it fails,
the card is omitted. The on-time versus late comparison appears only when
enough reviews are available.

![Figure 4.2.13 — UC13 View Topics and Topic Detail.](../../../diagrams/activity/UC13-view-topics.png){width=9cm height=16cm}

The Topics page loads the topic list and verdicts, showing "Could not load your
topics." on failure, and groups topics as not started, weak, developing or
mastered. Selecting a topic opens its detail page and loads its items; an
unknown topic shows "That topic doesn't exist.". A started topic shows its
mastery, history and items, while an unstarted topic shows no history and an
offer to start. Selecting the practice action begins a focused session (UC05).

![Figure 4.2.14 — UC14 View Accuracy.](../../../diagrams/activity/UC14-view-accuracy.png){width=7.6cm height=16cm}

Accuracy loads its data and shows "Could not load this page." on failure, or
the empty state when the learner has no answers. Otherwise the page displays
the accuracy trend chart, the weakest skills and formats, and the response-time
figures, each with a plain-language sentence. Selecting a skill opens the
corresponding topic detail (UC13).

![Figure 4.2.15 — UC15 View Learning Habits.](../../../diagrams/activity/UC15-view-habits.png){width=10cm height=16cm}

Habits loads the calendar and shows "Could not load this page." if it fails.
The page displays active days, the current streak and progress against the daily
goal. Selecting a day requests that day's record; the server validates the date
as `YYYY-MM-DD` and returns 400 "date must be YYYY-MM-DD." otherwise. A day with
activity shows its sessions and answers, and an empty day states that nothing
was practised.

![Figure 4.2.16 — UC16 Manage Profile.](../../../diagrams/activity/UC16-manage-profile.png){width=14cm height=14.6cm}

Profile displays the current display name and offers three actions. Editing the
name sends `PATCH /me`: a name longer than 80 characters returns a validation
error, an educator attempting to change the class code receives 403, and a save
failure shows "Could not save."; a successful save confirms the change. Replay
intro restarts the welcome tour for learners without asking for Terms again.
The third action opens the Terms of Service or Privacy Policy.

![Figure 4.2.17 — UC17 Export Own Answers.](../../../diagrams/activity/UC17-export-own-answers.png){width=12.7cm height=16cm}

The export starts from the "Your data" section of Profile. The request
`GET /export/attempts.csv` returns 401 "Sign in required." for an unauthenticated
caller. For a signed-in user the System reads that user's attempts and writes one
row per attempt, or the header row only when there are none, and returns the CSV
with a file name in the `Content-Disposition` header. The browser saves the
file.

![Figure 4.2.18 — UC18 Sign Out.](../../../diagrams/activity/UC18-sign-out.png){width=14cm height=8.6cm}

Sign-out is available from two places. On any page the user opens the account
menu in the top bar and selects "Sign out"; on the welcome screen the user
selects the sign-out action described in UC03. Clerk ends the session and the
System redirects to `/sign-in`.

![Figure 4.2.19 — UC19 View Class Overview.](../../../diagrams/activity/UC19-view-class-overview.png){width=9.9cm height=16cm}

The Educator opens the class page from the navigation. An account with no class
code is told to ask an administrator, while a non-educator or a code belonging
to another class receives 403. Invalid period or segment values fall back to the
four-week, Everyone defaults. The System aggregates attempts, memory and mastery
for the selected window and the previous one, replaces names and emails with
pseudonyms, and stops with "Could not load class <code>." on failure. An empty
segment shows "No learners match this segment."; a segment with fewer than five
learners is marked descriptive only. The overview then shows the four pillar
cards, the analysis sections and the learner table. Selecting a card jumps to
its section, changing a filter reloads every section through the same checks,
and selecting a learner row opens UC20.

![Figure 4.2.20 — UC20 View Learner Detail.](../../../diagrams/activity/UC20-view-learner-detail.png){width=12.5cm height=16cm}

Selecting a row requests the learner record by pseudonym, and the pseudonym is
resolved only inside the educator's own class; a learner outside it returns 404
"learner not in this class". A load failure shows "Could not read <pseudonym>.".
The page displays a summary sentence and the four pillar cards, and either "No
topics started yet." or the topic list. Expanding a topic shows the questions
missed in the window with how often each was missed, or states "No wrong answers
here in this window.". Memory, accuracy and consistency detail follow, and the
back link returns to the class overview (UC19).

![Figure 4.2.21 — UC21 Export Class Answers.](../../../diagrams/activity/UC21-export-class-answers.png){width=10.9cm height=16cm}

The class export is requested from the class overview. The server checks the
educator role and that the requested class code matches the educator's own
class, returning 403 "Requires educator role." or 403 "not your class" when
either check fails. It then reads the class's attempts and returns a CSV named
after the class, which the browser saves.
