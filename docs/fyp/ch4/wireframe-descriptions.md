# 4.4.1 Wireframe Descriptions

The wireframes describe the intended layout, content and states of every page
before the interface was built. They are low-fidelity sketches drawn with
PlantUML Salt, so they record structure, hierarchy and wording rather than final
visual design. The numbers and names inside them, such as "12 reviews due" or
"Learner K7Q2", are illustrative sample data and not live values; the headings,
labels, buttons and error messages are taken from the client code. Each wireframe
is identified by the W-number used in the source files and in the summary table
above, and the figures below are numbered 4.4.1 to 4.4.26 in that order. The
implemented pages that correspond to these sketches appear as screenshots in
4.6, which allows the design to be compared with what was built.

![Figure 4.4.1 — W01 Sign In.](../../../diagrams/wireframes/W01-sign-in.png){width=14cm height=8.1cm}

The sign-in page is a two-column frame, with the story panel on the left and the
sign-in panel on the right; on a phone the columns stack. The left panel carries
the brand, the eyebrow "Spaced practice · Japanese", the heading "Stop deciding
what to revise.", an illustration of the forgetting curve and a footer line
describing the product's scope. The right panel contains Clerk's embedded
sign-in form with the Google option, email and password fields, the Continue
button and a link to sign up, followed by a note on what the application stores
and the legal line linking Terms and Privacy. The split gives a first-time
visitor an explanation of the scheduler before asking for credentials, while the
form itself remains owned by the identity provider.

![Figure 4.4.2 — W02 Sign Up.](../../../diagrams/wireframes/W02-sign-up.png){width=14cm height=8.1cm}

The sign-up page reuses the same two-column frame and story panel as sign-in,
with only the right-hand copy and form swapped. The panel is headed "Create
account" and "Start your first plan.", explains that the first lesson starts
right after signing up, and contains Clerk's sign-up form with Google or email
and password plus a link back to sign in. The Clerk note and legal links are
identical to W01. Reusing one layout for both entry points means a new visitor
meets the same explanation of the product regardless of which page they reach
first, and the implementation maintains one component rather than two.

![Figure 4.4.3 — W03 Welcome, screen 1 of 3.](../../../diagrams/wireframes/W03-welcome-1.png){width=14cm height=13.3cm}

The first welcome screen introduces the division of work between learner and
scheduler. A top bar carries the brand and "Skip the intro", the progress line
reads "01 / 03", and the body is headed "You won't decide what to study." under
the eyebrow "Welcome". A preview card shows the learner's real plan for today,
here the "clear the deck" state with the number of reviews due, an estimated
duration and the start button, while the footer dock offers Back, disabled on
the first screen, and Next. Showing a live preview rather than a generic
illustration lets the new learner see what the first session will contain.

![Figure 4.4.4 — W04 Welcome, screen 2 of 3.](../../../diagrams/wireframes/W04-welcome-2.png){width=14cm height=12.8cm}

The second screen explains the scheduling model in plain language. Under the
eyebrow "How it works" and the heading "It remembers for you.", a short
paragraph states that every answer moves the next review and that a miss brings
the item back tomorrow. The body is occupied by a forgetting-curve chart showing
recall falling and each review lifting it and slowing the fall. The top bar
keeps the brand and Skip, the progress line reads "02 / 03", and the footer dock
again offers Back and Next. This is the only place before practice where the
learner is told the principle behind the scheduler, so the wording avoids
percentages and technical terms.

![Figure 4.4.5 — W05 Welcome, screen 3 of 3: setup.](../../../diagrams/wireframes/W05-welcome-3.png){width=13.9cm height=16cm}

The final welcome screen collects the two pieces of information needed to
personalise the plan. Under "Your pace" and "Set your daily goal.", it asks
"What should we call you?" with a display name prefilled from sign-in, offers
daily goal choices of 5, 10, 20 or 30 questions, and requires a tick on the
Terms and Privacy checkbox. The primary button "Start your first lesson →"
remains disabled until the box is ticked, with the explanation "Accept the Terms
of Service and Privacy Policy to continue." shown beneath it. The progress line
reads "03 / 03", Skip is removed on the last step, and Back remains available;
the goal can later be changed in Profile.

![Figure 4.4.6 — W06 Accept Updated Terms.](../../../diagrams/wireframes/W06-accept-terms.png){width=14cm height=10.1cm}

This screen appears when an existing account has accepted an older version of
the Terms. The top bar carries the brand and a "Sign out" action so that the
user is not trapped. The body shows the eyebrow "Legal · version 2026-12", the
heading "Before you continue." and text explaining that the version and date of
acceptance are recorded. A single checkbox accepts the Terms of Service and
Privacy Policy, marked as updated on a date, and the footer dock contains the
hint "Tick the box to continue." and the button "Accept and continue →", which
stays disabled until the box is ticked. The screen deliberately has no dismiss
action other than signing out.

![Figure 4.4.7 — W07 Home.](../../../diagrams/wireframes/W07-home.png){width=14cm height=10.4cm}

Home is organised as a briefing rather than a menu. Below the app shell, a date
line and a time-aware greeting sit beside the streak pill. The "Today" card
gives the state of the deck, the number due, a progress line and a single start
button, with a secondary link to see what is due and the daily goal bar. Beside
it, "The coach" offers a short headline and three suggested activities. A full
width "The read" band carries the written insight and its source label, and
"Where you stand" presents four cards for Memory, Topics, Accuracy and
Consistency, each with a status word, a headline value and a small visualisation.
The four cards link to their progress pages, and Terms and Privacy sit at the
foot.

![Figure 4.4.8 — W08 Practice, start a session.](../../../diagrams/wireframes/W08-practice.png){width=14cm height=13.7cm}

Practice answers the question "What to do next" with one recommendation and one
alternative. The "Next up" card names a topic, shows its status, mastery
percentage and due count, states why it was chosen, and carries a primary start
button plus a "Why this one?" disclosure. The "All topics" card describes a
mixed session, gives the number of questions and topics, draws the mix share as
a four-part bar with a legend, and explains the topics in a "Which topics?"
disclosure. A link to browse all topics sits below. The sketch also records the
empty state, with "Nothing to practise yet" and an instruction to open a topic
lesson, which is what a learner with no uncovered topics sees instead of the
start cards.

![Figure 4.4.9 — W09 Practice, session in progress.](../../../diagrams/wireframes/W09-practice-resume.png){width=14cm height=9.7cm}

When an unfinished session exists, both start cards are replaced by a single
"Session in progress" card. The card shows the answered count, the session name,
how many questions remain, the number of answers saved and a progress bar. It
offers "Resume session →" and a secondary "Discard" action, and states that new
sessions are paused until the open one ends. The sketch notes that the primary
button changes to "See summary →" when every question has been answered. Showing
one resume card rather than the usual recommendations enforces the one-session-
at-a-time rule in the interface and makes the pause in new sessions explicit.

![Figure 4.4.10 — W10 Topic Lesson.](../../../diagrams/wireframes/W10-topic-lesson.png){width=14cm height=11.2cm}

A topic that has not been opened begins with a lesson overlay. Its header gives
the number of cards, the topic name and a one-line summary, with Skip and a
close control; the close control's title states that nothing is recorded until
the lesson is finished. The progress line and bar show "01 / 05". The central
card displays one kana in large type, its reading, a mnemonic tip and a "Hear
it" button. The footer dock offers Back, disabled on the first card, and Next,
which becomes "Start practising →" on the last card. The sketch notes that Skip
starts the questions without recording the lesson and that the X quits without
recording anything.

![Figure 4.4.11 — W11 Question, multiple choice.](../../../diagrams/wireframes/W11-question.png){width=14cm height=7.5cm}

The question screen shows one question at a time. The header names the session
and question number, shows how many have been answered and offers a leave
control, while the progress bar runs underneath. The prompt row holds the
question and a reason chip indicating why the item was chosen, such as "Due
today" or "Missed twice", which opens the Why sheet. On the first question of a
session a hint reads "Tap Why to see how this question was chosen.". The answer
area contains four options, and the footer notes that the chip labels include
due, missed, weak topic, new, refresher and second look. The leave control asks
for confirmation through the dialog in W15.

![Figure 4.4.12 — W12 Other Question Formats.](../../../diagrams/wireframes/W12-question-formats.png){width=14cm height=3.9cm}

Four panels record the remaining question formats. In Listen, the prompt asks
which kana was heard, a play button sits above four options and the audio can be
replayed. Look-alike presents the same four-option structure with the tag
"Look-alikes: look closely" and similar-looking kana as distractors. Build the
word shows empty slots, a row of kana tiles, and Clear and Check buttons, with
the instruction "Tap the tiles in order". Type the answer shows a romaji text
field with the placeholder "Type in romaji, e.g. ka" and a Check button, plus the
near-miss wording "So close: you typed si, the answer is shi.". Together the
four panels show that the interface supports recognition, discrimination,
production and recall without changing the surrounding question frame.

![Figure 4.4.13 — W13 Feedback after an answer.](../../../diagrams/wireframes/W13-feedback.png){width=14cm height=10.4cm}

After an answer the same question remains visible with its options marked. A
correct option carries a check, a wrong choice carries a cross, and the colours
are paired with icons so meaning does not depend on colour alone. A feedback
block beneath the options gives a verdict ("Correct" or "Not quite"), the
explanation and the scheduler's adaptation line, for example "Reset · back
tomorrow" or "next review in 6 days", with a disclosure for the comparison of
this answer against the right and missed alternatives. The fixed bottom dock
shows the question count and "Next question →", which reads "Finish session" on
the last question.

![Figure 4.4.14 — W14 Session Summary.](../../../diagrams/wireframes/W14-session-summary.png){width=12.3cm height=16cm}

The summary reports the outcome of the session in a single vertical page. The
header carries the session type, the verdict heading "Strong session", the score
and a small table of right answers, total answers and average time. "What the
app did" translates the scheduler's work into counts of items that came back on
schedule, gaps that grew, items returning tomorrow and items added from weak
topics. The "To fix" card lists the missed items with the pluralised count, says
that only those questions are repeated, and offers the redo button. The footer
offers "Practise again" and "Browse topics →"; a redo session ends with the
heading "Second look complete" instead.

![Figure 4.4.15 — W15 Practice dialogs.](../../../diagrams/wireframes/W15-dialogs.png){width=14cm height=2.8cm}

Three modal panels are drawn side by side. The leave dialog asks "Leave this
session?" and reassures the learner that answers are saved and a Continue card
will appear. The discard dialog asks "Discard this session?" and explains that
answers already given are saved while unanswered questions will not be asked.
The third panel is the "Why this question" sheet, opened from the reason chip: it
shows the item, the reason, a "Because → So the app" explanation pair, a small
table of memory now, attempts, and the next interval if right or wrong, plus the
memory-over-time graph and a note that the timer is paused while the sheet is
open. Confirmations exist because both leaving and discarding have consequences
that are hard to undo by accident on a phone.

![Figure 4.4.16 — W16 Memory.](../../../diagrams/wireframes/W16-memory.png){width=13.9cm height=16cm}

Memory opens with the shared pillar frame and a verdict card that states in one
sentence how many items are slipping, with a health bar and a primary review
button. The item list is grouped into "Needs you now", "Coming up" and "Holding
strong", each item showing its recall percentage, and a "Review all" button
starts the items that need attention. Below the list, "If you stop reviewing"
projects the weakest items over the next days against a dashed forgotten line,
and a further card compares the adaptive schedule with a fixed course. A
"Show details" drawer holds the full tables and method explanation. The sketch
places explanation next to every number so the learner can see why an item is
due.

![Figure 4.4.17 — W17 Item Card.](../../../diagrams/wireframes/W17-item-card.png){width=14cm height=10.2cm}

The item card is a sheet opened from any item. Its header names the item, its
reading and topic, shows a status badge such as "Soon", and offers a close
control. A short explanation states why the item is scheduled as it is, followed
by a four-cell table of current recall, next review date, right answers and
total answers. A speed section reports usual, fastest and slowest response times
with a strip showing how many were fast, right, slow or wrong. Below, a
memory-over-time graph marks each review and a history strip records the sequence
of outcomes. Two actions close the sheet: practise the topic, or open the
explanation of how the estimate is worked out.

![Figure 4.4.18 — W18 Topics.](../../../diagrams/wireframes/W18-topics.png){width=14cm height=14cm}

The Topics page opens with a verdict card summarising mastery, the number of
topics opened and a visual grid of all topics. The body groups topics under
Hiragana, Katakana and Vocabulary, with each topic drawn as a badge carrying a
mastery indicator and, where relevant, a due count. A primary button offers the
next topic. Each badge opens the topic detail in W19, and the page footer has a
"How we work this out" drawer. Grouping by script and vocabulary gives the
learner the curriculum structure rather than an undifferentiated list, while the
badges show progress at a glance.

![Figure 4.4.19 — W19 Topic Detail.](../../../diagrams/wireframes/W19-topic-detail.png){width=14cm height=10.6cm}

Topic detail is headed by the topic name, its status badge, the mean recall, how
many items have been seen and how many are due. The primary button changes with
state: "Practise →" for a started topic, "Start the lesson →" for a new one, and
"Resume your session →" when a session is open. A grid of item tiles lists each
item with its reading and either a recall bar and percentage or a "New" label.
Selecting a seen item opens the item card in W17. The sketch therefore connects
the topic-level summary to the individual items that produce it without exposing
raw answer history on the page itself.

![Figure 4.4.20 — W20 Accuracy and Speed.](../../../diagrams/wireframes/W20-accuracy.png){width=14cm height=14.4cm}

The Accuracy page leads with a verdict card for the last fourteen days: a large
accuracy percentage, a status badge, a change indicator and a comparison with the
previous period. A line chart plots daily accuracy with the on-track line and
the shaded review window, and a summary strip reports median response time,
quick-answer share, days above the line and all-time accuracy. "What's costing
you" separates the misses into causes such as look-alike pairs, forgotten items,
slow answers, carelessness and still-learning items, each with a count and
examples. A note records the state shown before enough answers exist. The page
thus explains the accuracy figure rather than only reporting it.

![Figure 4.4.21 — W21 Habits, with the day sheet.](../../../diagrams/wireframes/W21-habits.png){width=14cm height=6.6cm}

The Habits page combines a verdict card, a calendar and a day sheet. The verdict
card summarises the last seven active days, the current streak and a practice
button, followed by a month calendar shaded by practice volume with a
less-to-more legend and the month's totals. The day sheet on the right opens for
a selected date and shows questions answered, accuracy, active minutes, new and
review counts, the sessions that day, the topics practised and the items missed.
A single sheet component serves both Habits and Accuracy, which keeps the day
record identical whichever page it is opened from.

![Figure 4.4.22 — W22 Profile.](../../../diagrams/wireframes/W22-profile.png){width=14cm height=10cm}

Profile shows the account identifier and role badge at the top, then a display
name field with a Save changes button and a confirmation status. The "Your data"
section explains the CSV export and provides "Download my answers (CSV)", and
offers "Replay the intro" for learners. The legal line lists Terms, Privacy and
the accepted version and date where recorded. The sketch keeps account settings
and data rights on one page, so the export and the record of consent are
discoverable without a separate settings hierarchy.

![Figure 4.4.23 — W23 Educator, class overview.](../../../diagrams/wireframes/W23-educator-overview.png){width=14cm height=15.8cm}

The educator overview is a full-page review for one class. Its header names the
class, gives the learner count and current period, and carries the class CSV
download. Period and segment controls sit below, followed by four pillar cards
with status words and headline figures. Subsequent sections report memory bands,
topics by wrong share with question-type and stage-flow summaries, accuracy over
weeks, and consistency. The learner table lists pseudonyms with last active,
sessions, accuracy, gain, stage, due count and a flag, and each row opens the
learner detail in W24. The note at the foot records that no names or email
addresses reach the page and that detail is opened one learner at a time.

![Figure 4.4.24 — W24 Educator, learner detail.](../../../diagrams/wireframes/W24-educator-learner.png){width=14cm height=13.7cm}

Learner detail opens from a table row with a back link to the class. The header
identifies the learner by pseudonym and flag, states the stage and last active
day, and gives a plain-language summary sentence covering answers, accuracy,
mastery change, weakest topic and items at risk. Four pillar cards follow, then
an expandable topic list: an expanded topic shows wrong-share and mastery and
lists the specific missed prompts with their miss counts. Memory, accuracy and
consistency detail sit below. The sketch preserves anonymity while still letting
the educator follow one learner's difficulties to the level of the question.

![Figure 4.4.25 — W25 Terms of Service and Privacy Policy.](../../../diagrams/wireframes/W25-legal.png){width=14cm height=11cm}

The legal pages share one frame: a top bar with the brand and a Home link, a
"Legal" eyebrow, a title, the effective date and version, numbered sections, and
a footer with the project line and links between Terms and Privacy. The sketch
shows the nine Terms sections from "What this is" to "Contact" and notes that the
Privacy Policy uses the same frame with ten sections, including what is
collected, who processes it, classes and educators, retention and user choices.
Both pages are reachable without signing in, which allows a visitor to read them
before creating an account.

![Figure 4.4.26 — W26 Phone Layout.](../../../diagrams/wireframes/W26-phone.png){width=14cm height=12.5cm}

The final wireframe shows Home and a question at phone width. The desktop top-bar
text links are replaced by a bottom tab bar with icons and labels for Home,
Practice, Topics and Profile, and the Educator tab when the role permits it. On
Home, content stacks into a single column: greeting and streak, the today card,
the coach, and the four standing cards in a two-by-two grid. On the question
screen the options also stack vertically and the progress bar and leave control
remain within the viewport. The sketch records that the same components are
reused and only the layout rules change at the breakpoint, avoiding a separate
mobile codebase.
