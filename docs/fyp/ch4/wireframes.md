# 4.4 Wireframes

Low-fidelity wireframes for every page, drawn with PlantUML Salt. Sources: `wireframes/W01-W26.puml`. Rendered images: `diagrams/wireframes/` (gitignored); regenerate with `bash docs/fyp/render-diagrams.sh`.

The numbers and names in the wireframes (for example "12 reviews due", "Learner K7Q2") are **illustrative sample data**, not live values. Layout, headings, button labels and messages are taken from the client code.

| Figure | Page | Route | Use cases |
|---|---|---|---|
| W01 | Sign In | `/sign-in` | UC02 |
| W02 | Sign Up | `/sign-up` | UC01 |
| W03-W05 | Welcome screens 1-3 (goal and Terms) | `/welcome` | UC03 |
| W06 | Accept updated Terms | `/accept-terms` | UC03 |
| W07 | Home | `/` | UC11 |
| W08 | Practice, start a session | `/practice` | UC04, UC05 |
| W09 | Practice, session in progress | `/practice` | UC10 |
| W10 | Topic lesson | `/practice` | UC06 |
| W11 | Question, multiple choice | `/practice` | UC07 |
| W12 | Listen, look-alike, build, type formats | `/practice` | UC07 |
| W13 | Feedback after an answer | `/practice` | UC07 |
| W14 | Session summary with redo | `/practice` | UC08, UC09 |
| W15 | Leave, Discard and Why-this-question dialogs | `/practice` | UC07, UC10 |
| W16 | Memory | `/progress/memory` | UC12 |
| W17 | Item card | sheet | UC12 |
| W18 | Topics | `/progress/topics` | UC13 |
| W19 | Topic detail | `/progress/topics/:skillId` | UC13 |
| W20 | Accuracy and speed | `/progress/accuracy` | UC14 |
| W21 | Habits with the day sheet | `/progress/habits` | UC15 |
| W22 | Profile | `/profile` | UC16, UC17 |
| W23 | Educator, class overview | `/educator` | UC19, UC21 |
| W24 | Educator, learner detail | `/educator` | UC20 |
| W25 | Terms of Service and Privacy Policy | `/terms`, `/privacy` | UC01, UC03 |
| W26 | Phone layout (bottom tab bar) | all | all |

---

# Element inventory (from the code)

The lists below record every region and element on each page, with the exact text in double quotes. Use them to write the description under each wireframe, and to build the unit test tables in 4.5.


## Wireframe element inventory — learner flow (Flow A)

Source: React client in `client/src`. Strings in double quotes are exact visible
text; `<name>`, `<n>`, `<topic>` etc. are dynamic placeholders. Element types are
tagged in brackets. Desktop vs phone noted only where the layout changes.

---

### App shell — all signed-in pages
Route: wraps every signed-in route (`/`, `/practice`, `/progress/topics`, `/profile`, `/educator`). File: `client/src/components/AppShell.tsx`

- Top bar [card/region]
  - Brand, links to "/" [image/icon]+[link] (warm `TopBar`, the あ mark + name)
  - Nav links (desktop/tablet only) [list]
    - "Home" [link] → `/`
    - "Practice" [link] → `/practice`
    - "Topics" [link] → `/progress/topics`
    - "Profile" [link] → `/profile`
    - "Educator" [link] → `/educator` (only when `role === 'educator'`)
  - Clerk account button on the right [button] (`<UserButton />`, avatar menu)
  - Thin route-change progress bar at very top [progress bar]
- Main content [region]
- Bottom tab bar (phones only; hidden on desktop) [tabs]
  - Same destinations as nav, each as icon + label: "Home", "Practice", "Topics", "Profile" (+ "Educator" for educators) [tabs]

Note: on desktop the top-bar text links show and the bottom tab bar is hidden; on phones the text links hide and the bottom tab bar shows.

---

### Sign in — default
Route: `/sign-in`. File: `client/src/pages/SignInPage.tsx`

Two-column frame (story left, panel right); on phones the columns stack.

- Left: story panel [region]
  - Brand "Adaptive Learning" with あ mark [image/icon]+[heading]
  - Eyebrow "Spaced practice · Japanese" [badge]
  - "Stop deciding what to revise." [heading]
  - Intro paragraph about scheduling reviews [text]
  - Forgetting-curve chart (`MemoryCurve`) [chart]
  - Footer "Hiragana to kanji · one plan a day · works on a phone" [text]
- Right: sign-in panel [card]
  - Kicker "Sign in" [badge]
  - "Welcome back." [heading]
  - "Use your Google account to continue. This app never sees your password." [text]
  - Clerk sign-in form [card] (one embedded box: email [input], password [input], "Continue" [button], "Continue with Google" [button], divider, link to sign up)
  - "Sign-in is handled by Clerk. This app stores your name, email and practice data, and nothing else." [text]
  - "By continuing you agree to the" "Terms of Service" [link] "and" "Privacy Policy" [link]. [text]

---

### Sign up — default
Route: `/sign-up`. File: `client/src/pages/SignInPage.tsx` (same frame, swapped copy)

- Left: identical story panel to sign-in (see above)
- Right: sign-up panel [card]
  - Kicker "Create account" [badge]
  - "Start your first plan." [heading]
  - "Use your Google account. Your first lesson starts right after this." [text]
  - Clerk sign-up form [card] (email [input], password [input], "Continue" [button], "Continue with Google" [button], link back to sign in)
  - Same Clerk note + legal line as sign-in [text]

---

### Welcome / onboarding — screen 1 "Welcome"
Route: `/welcome` (step 0). File: `client/src/pages/WelcomePage.tsx`

- Top bar [region]
  - Brand "Adaptive Learning" + あ mark [image/icon]+[heading]
  - "Skip the intro" [button] (shows "Back to Home" when replaying from Profile)
- Progress: "01" "/ 03" [text] + progress track [progress bar]
- Body [region]
  - Eyebrow "Welcome" [badge]
  - "You won't decide what to study." [heading]
  - Body paragraph ("Each day the app gives you one plan…") [text]
  - Plan preview card (`PlanPreview`, reflects today's real plan) [card]
    - One of: "Today · clear the deck" + "<n>" "reviews due" "≈ <n> min" + "Start <n> reviews →"; or "Today · move forward" + "<topic>"/"A new topic" + "Start the lesson →"; or "Today" + "Nothing due yet."/"Day clear." + "Browse topics →" (the CTA text here is display-only) [text]/[badge]
- Footer dock [region]
  - "Back" [button] (disabled on step 1)
  - "Next →" [button]

### Welcome / onboarding — screen 2 "How it works"
Route: `/welcome` (step 1). Same file.

- Top bar + progress "02 / 03" (as above) [region]/[progress bar]
- Body [region]
  - Eyebrow "How it works" [badge]
  - "It remembers for you." [heading]
  - Body paragraph ("Every answer moves the next review…") [text]
  - Forgetting-curve chart (`MemoryCurve`) [chart]
- Footer dock: "Back" [button], "Next →" [button]

### Welcome / onboarding — screen 3 "Your pace" (setup)
Route: `/welcome` (step 2). Same file.

- Top bar (Skip hidden on last step unless replaying) + progress "03 / 03" [region]/[progress bar]
- Body [region]
  - Eyebrow "Your pace" [badge]
  - "Set your daily goal." [heading]
  - Body paragraph ("A short session every day…") [text]
  - Setup form [region]
    - "What should we call you?" [input] + helper "From your sign-in. Correct it if you like." [text]
    - "Daily goal · questions" [text]; goal choices 5 / 10 / 20 / 30 (+ current goal) as toggle buttons [radio/chips] + helper "You can change this any time in Profile." [text]
    - Terms checkbox (only when terms not yet accepted): "I agree to the" "Terms of Service" [link] "and" "Privacy Policy" [link]. [checkbox]
- Footer dock [region]
  - "Back" [button]
  - "Start your first lesson →" [button] (disabled until terms accepted; title "Accept the terms to continue"); shows "Saving…" while submitting
  - Inline error "Accept the Terms of Service and Privacy Policy to continue." [text]

### Accept terms
Route: `/accept-terms` (AcceptTermsPage). File: `client/src/pages/WelcomePage.tsx`

- Top bar [region]
  - Brand "Adaptive Learning" + あ mark [heading]
  - "Sign out" [button]
- Body [region]
  - Eyebrow "Legal · version <version>" [badge]
  - "Before you continue." [heading]
  - "Please read and accept the Terms of Service and Privacy Policy to keep using Adaptive Learning. We record the version and the date you accept." [text]
  - Checkbox: "I agree to the" "Terms of Service" [link] "and" "Privacy Policy" [link]. "Updated <date>." [checkbox]
- Footer dock [region]
  - Error "Tick the box to continue." / save error [text]
  - "Accept and continue →" [button] (disabled until ticked; "Saving…" while pending)

Note: error fallback state renders "Could not load your account." [heading] + "Reload the page to try again." [text].

---

### Practice — idle page "What to do next" (no active session, has a recommendation)
Route: `/practice`. File: `client/src/pages/PracticePage.tsx`

- Header [region]
  - Eyebrow "Practice" [badge]
  - "What to do next" [heading]
  - "One session at a time. The app picks the questions closest to slipping." [text]
  - Info button (opens "Practice" help popover) [button]
- "Next up" card [card]
  - Eyebrow "Next up" [badge] + state line ("New lesson" / "<status> · <n>% · <n> due") [badge]
  - Topic medal [image/icon] + "<topic>" [heading]
  - Reason line (one of: "A short lesson comes first, then the questions." / "Starts with the items closest to slipping." / "A review to keep it from fading.") [text]
  - Start CTA [button] (label from `topicStartLabel`; "Starting…" while loading)
  - "Why this one?" disclosure [disclosure] → reveals verdict meaning + comparison [text]
- (If topics opened) "or" divider [text], then "All topics" mixed-session card [card]
  - Eyebrow "All topics" [badge] + "<n> questions"/"<n> topics" [badge]
  - Kana stack icon [image/icon] + "Mixed session" [heading]
  - Reason ("Due reviews, weak spots and new items from the <n> topics you've opened.") [text]
  - Mix share bar + legend ("<n>% due reviews / weak topics / new items / refreshers") [chart]
  - "Start mixed session →" [button] (plus "Reading your mix…" / "Could not read the mix; you can still start." [text])
  - "Which topics?" disclosure [disclosure] → topic badge wall [list] + "Tap a topic to see what's in it." [text]
  - "Start a baseline set (research)" [button] (only when `VITE_SHOW_BASELINE=true`)
- "Browse all topics →" [link]

### Practice — locked / resume (session in progress)
Route: `/practice`. Same file. Shown when an unfinished server session exists; both start cards are suppressed.

- Header as above [region]
- "Session in progress" resume card [card]
  - Eyebrow "Session in progress" [badge] + count "<answered> / <total>" [badge]
  - Topic medal or kana stack [image/icon] + "<focusName>" or "Mixed session" [heading]
  - "<n> left · answers saved" [text]
  - Progress bar [progress bar]
  - "Resume session →" [button] (or "See summary →" if all answered; "Opening…" while loading)
  - "Discard" [button]
  - "Your answers are saved. New sessions are paused until this one ends." [text]

### Practice — empty "Nothing to practise yet"
Route: `/practice`. Same file. Shown when no active session and no recommended topic.

- Header as above [region]
- Empty card [card]
  - Eyebrow "Start here" [badge]
  - "Nothing to practise yet" [heading]
  - "Open a topic and its first lesson to add words to your deck." [text]
  - "Browse topics →" [button]

Note: a separate guard state "No questions in this session" [heading] + "The plan came back empty. Start again from the Practice page." [text] + "Back to Practice" [button] shows if a started session has zero questions.

### Practice — topic lesson (IntroLesson)
Route: `/practice` (lesson overlay). File: `client/src/components/IntroLesson.tsx`

- Lesson header [region]
  - Eyebrow "Lesson · <n> cards" [badge]
  - "<topic>" [heading]
  - Summary line (optional) [text]
  - "Skip" [button]
  - Quit-lesson X icon [button] (title "Quit lesson (nothing is recorded until you finish)")
- Progress "<nn> / <nn>" [text] + bar [progress bar]
- Card [card]
  - Large display word (Japanese) [heading]
  - Reading [text]
  - Meaning (optional) [text]
  - Tip [text]
  - "Hear it" [button] (only if speech available)
- Fixed bottom nav dock [region]
  - "Back" [button] (disabled on first card)
  - "Next →" [button], or on last card "Start practising →" [button] ("Starting…" while busy)

### Practice — question screen (answering)
Route: `/practice` (active question). Files: `PracticePage.tsx`, `client/src/components/questionTypes.tsx`

- Header [region]
  - Eyebrow "<focusName> · Question <n> of <n>" [badge]
  - "<n> answered" [text]
  - Leave-session X icon [button] (title "Leave session (your answers are saved)")
- Progress bar [progress bar]
- Prompt row [region]
  - "<prompt>" (the question text) [heading]
  - "Why" reason chip [button] (icon per kind: Missed twice / Due today / Weak topic / New / Refresher / Second look; opens the "why" sheet [modal])
  - First-question hint "Tap Why to see how this question was chosen." [text]
- Question body [region] — varies by type:
  - **mcq** (default): 4 option buttons [radio/chips]; after answering the correct one turns green with a check, a wrong pick red with an X, the rest dimmed.
  - **listen**: large play button "Hear it" / "Tap to play" [button] (auto-plays; fallback text if no sound/voice), then the 4 options [radio/chips].
  - **lookalike**: tag "Look-alikes: look closely" [text] above the same 4 options [radio/chips].
  - **build**: slot row ("Tap the tiles in order") [region], source tiles [radio/chips], "Clear" [button] + "Check" [button]; after a wrong answer "Answer: <answer>" [text].
  - **type**: romaji text field (placeholder "Type in romaji, e.g. ka") [input] + "Check" [button]; after a wrong answer a note ("So close: you typed <x>, the answer is <y>." / "The answer is <y>.") [text].

### Practice — feedback (after answering)
Route: `/practice` (same question, result shown). Same files.

- Feedback block (green/red) [card]
  - "Correct" or "Not quite" with icon [heading]
  - Explanation [text]
  - Adapted/Reset line [disclosure] → "next review <when>" / "back tomorrow"; expands to two cards ("This answer" vs "If right"/"If missed") [card] + note + "See the full item" [button]
- Fixed bottom advance dock [region]
  - "<n> / <n>" [text]
  - "Next question →" [button] (or "Finish session" on the last question)
- Optional item card sheet ("See its card") [modal]

### Practice — "Why this question" sheet
Route: `/practice` (modal over question). File: `client/src/components/practiceEngine.tsx`

- Modal [modal] (close X)
  - Header: the shown prompt word, or "Listen" with sound icon [heading]
  - Reason badge ("New" / "Second look" / "Weak topic" / "Refresher" / "Missed twice" / "Due today") [badge]
  - "Because → So the app" explanation pair [text]/[chart]
  - Stats grid: "Memory now", "Right", "If right" + "<when>", "If wrong" + "<when>" [table]
  - "Memory over time" [heading] + item memory graph [chart] (if history exists)
  - "Timer paused · the reading appears after you answer" [text]

### Practice — session summary
Route: `/practice` (summary view). File: `client/src/pages/PracticePage.tsx`

- Summary header [region]
  - Eyebrow "Session complete" (or "Second look complete" for a redo) [badge]
  - Verdict heading: "Strong session" / "Progress made" / "A tough set" / "No answers yet" [heading]
  - "<correct> of <answered> right · <focusName>." [text]
  - Score "<pct>%" + "accuracy" [badge]
- Stats row: "Right" <n>, "Answers" <n>, "Average" <n>s [table]
- "What the app did" engine summary [card]/[list] (rows: came back, grew longer, come back tomorrow, extra from weak topic, new items met)
- Redo section (when there are misses) [card]
  - Eyebrow "To fix" [badge]
  - "One to take again." / "<n> to take again." [heading]
  - "Only the ones you missed. Same questions, nothing new." [text]
  - Missed-item chips [radio/chips] (up to 6, then "+<n>")
  - **Redo button** "Redo the one you missed →" / "Redo the <n> you missed →" [button] ("Starting…" while loading)
- (Redo sessions) note "Still <n> to fix. They'll be back tomorrow." [text]
- Actions [region]
  - "Practise <focusName> again" / "Practise again" [button]
  - "Browse topics →" [button]

### Practice — "Leave this session?" dialog
Route: `/practice` (modal). File: `PracticePage.tsx` + `components/Modal.tsx`

- Modal [modal] (close X, Esc, backdrop tap)
  - "Leave this session?" [heading]
  - "Your answers are saved. Practice will show a Continue card so you can pick up here." [text]
  - "Keep practising" [button]
  - "Leave" [button]

### Practice — "Discard this session?" dialog
Route: `/practice` (modal, from the resume card). Same files.

- Modal [modal]
  - "Discard this session?" [heading]
  - "Your <n> answers are already saved. The questions you haven't answered won't be asked." [text]
  - "Keep practising" [button]
  - "Discard session" [button] ("Discarding…" while pending)

---

### Profile
Route: `/profile`. File: `client/src/pages/ProfilePage.tsx`

- Header [region]
  - Eyebrow "Profile" [badge]
  - "Your profile" [heading]
  - "<email>" [text]
  - Role badge "Educator" / "Learner" [badge]
- Settings form [region]
  - "Display name" [input] (max 80 chars)
  - "Save changes" [button] ("Saving…" while pending)
  - Status "Saved." / error text [text]
- "Your data" section [region]
  - "Your data" [heading]
  - Hint about the CSV ("Download every answer you've given as a spreadsheet (CSV): …") [text]
  - "Download my answers (CSV)" [button]
  - (Learners only) "Replay the intro" [link] "· the three-screen explanation you saw when you joined." [text]
- Legal line [text]: "Terms of Service" [link] "·" "Privacy Policy" [link] "· accepted <date> (v<version>)" (date/version only if recorded)

Note: loading shows a skeleton; error shows "Could not load your profile." [text].

---

### Terms of Service (brief)
Route: `/terms`. File: `client/src/pages/LegalPage.tsx`

- Legal bar [region]: brand "Adaptive Learning" + あ mark [link], "← Home" [link]
- Head [region]: eyebrow "Legal" [badge], "Terms of Service" [heading], "Effective <date> · version <version>" [text]
- Body: numbered sections [list] — "1. What this is", "2. Your account", "3. Acceptable use" (with a bulleted do-not list), "4. Content and estimates", "5. Your data" (links to Privacy), "6. Availability and changes", "7. Ending use", "8. Liability", "9. Contact" [heading]+[text]
- Footer [region]: "Adaptive Learning · a final-year project" [text], "Terms" [link] "·" "Privacy" [link]

### Privacy Policy (brief)
Route: `/privacy`. Same file.

- Same legal bar / head / footer frame as Terms (title "Privacy Policy") [region]
- Body: numbered sections [list] — "1. What we collect" (bulleted), "2. Why we use it", "3. Who processes it" (Clerk / MongoDB Atlas / OpenRouter bullets), "4. Classes and educators", "5. Cookies", "6. How long we keep it", "7. Your choices", "8. Children", "9. Changes", "10. Contact" [heading]+[text]

## Element inventory — learner screens (low-fi wireframes)

Source: React client in `client/src`. Strings in "double quotes" are exact static visible text; `<n>`, `<topic>`, `<percent>` etc. are dynamic placeholders. The app shell (top bar: brand + nav Home/Practice/Topics/Profile; phone bottom tab bar) wraps every page and is not re-described.

---

### Shared pillar frame (used by Memory, Accuracy*, Habits, Topics)

`client/src/components/PillarLayout.tsx` lays out, top to bottom:

- [link] "← Home" back link (Topic detail uses "← Topics" or "← Practice"; Accuracy hard-codes "← Home").
- [heading] h1 page title, with an optional [badge] beside it (`titleExtra`).
- [card] VerdictCard "In short" (`verdict.tsx`, pages 2/3/6; the Topics page uses it too):
  - [badge] status pill — one of "Good" / "Watch" / "Act" / "New".
  - [heading] headline line `<headline>`.
  - [text] meaning line `<meaning>`.
  - optional [chart/visual] `verdictVisual` slot (health bar, calendar, topic grid…).
  - [text] comparison line `<comparison>` (shown only when `showComparison`).
  - [button] primary action `<action.label>` (navigates).
  - [disclosure] "ⓘ" info button in the card head ("In short") expands what the pillar measures + the rule behind the status word.
- [list/grid] main section `pillar-grid` — page-specific sections (see each page).
- [disclosure] "Show details" drawer (collapsed) — full charts/tables.
- [disclosure] "How we work this out" drawer (collapsed) — plain-language method.

Note: Topics and Memory pass `showComparison={false}`; a page with no verdict (not used by these six) instead shows a lead line + "What this means" intro.

---

### 1. Home — loaded (`/`)

`HomePage.tsx`. Not a pillar page; its own `proto` container.

- Header row
  - [text] eyebrow: today's date, e.g. "Monday, 1 January".
  - [heading] h1 greeting "Good morning"/"Good afternoon"/"Good evening"/"Up late" + ", <firstName>".
  - [badge] streak pill with flame icon: "<n>-day streak" or "No streak yet".
- [card] "Today" hero (state-dependent eyebrow + body):
  - eyebrow one of "Today · clear the deck" / "Today · move forward" / "Today · rest" / "Today · done".
  - **reviews state:** [text] big "<due> reviews due" + "<n> of <due> in this session · ≈ <n> min"; [button] "Start <n> reviews →"; [link] "See what's due" + " · then <lesson>" or [link] "browse topics".
  - **lesson state:** [heading] "<lessonName>"; [text] "A new topic · ≈ <n> min"; [button] "Start the lesson →"; [text]+[link] "Reviews are clear. Browse topics".
  - **done/rest state:** [heading] "Rest day." / "Day clear."; [text] summary line; [button] "Browse topics →" or "Practise a little more →"; [text] "Come back tomorrow; reviews will be waiting."
  - [progress bar] daily goal (when set): label "Daily goal"/"Daily goal met" + "<n> of <goal> today" + bar.
- [card] "The coach":
  - [text] eyebrow "The coach"; [heading] headline `<headline>` (or "Writing today's note…", "The coach is unavailable right now.").
  - [list] pick strand — each [link] node: label, meta (or [text] "Nothing to chase. Rest is part of the plan.").
- [text] cleared note (non-review states, when answered>0): "<n> answered today" + "Moved here so the next move gets the room."
- [card] "The read" InsightBand:
  - [text] eyebrow "The read"; [badge] source "AI-written" / "Built-in".
  - [text] summary sentences (or "The summary is unavailable right now. Everything else on this page is up to date.").
- [card] "Where you stand" deck — [heading] "Where you stand", then ReadoutGrid of 4 [card] ReadoutCards, each a [link] to its pillar:
  - "01 Memory" → `/progress/memory`: value "<holding>/<total> holding", qualifier "<n> slipping"/"nothing slipping", [chart] segment bar.
  - "02 Topics" → `/progress/topics`: "<opened>/<total> opened", "<n> mastered", [chart] matrix.
  - "03 Accuracy" → `/progress/accuracy`: "<percent>% right", "<n>s typical"/"no timing yet", [chart] sparkline.
  - "04 Consistency" → `/progress/habits`: "<n>/7 days", "<n>-day streak"/"no streak yet", [chart] 7-day dots.
- [text] footer [link] "Terms" · [link] "Privacy".

### 1a. Home — loading / error

- Loading: skeleton of the same shape ([text] SR-only "Loading your briefing…").
- Error: [text] "Could not load your home."

---

### 2. Memory — has items (`/progress/memory`)

`MemoryPage.tsx` in the shared frame.

- Frame: back "← Home"; h1 "Memory"; [badge]/[button] "ⓘ How it works" beside title (opens engine walkthrough).
- [card] VerdictCard with `verdictVisual` = MemoryHealth:
  - [text] "Still holding" + big "<kept> of <seen>"; side "<n> learned this week".
  - [chart] strong/fading/at-risk bar; [text] legend "<n> strong / <n> fading / <n> at risk".
  - [chart] optional "Retention over time" sparkline + sentence.
- [card] ItemGroups "Your <n> items" (span-all):
  - [button] "All <n> →" (opens all-items table modal); [text] ⓘ card head; [chips] badge legend "Due / Missed / Soon / Strong".
  - Three groups, each [heading] h4 + count: "Needs you now", "Coming up", "Holding strong".
    - [chips] grid of item chips (cap 8 + "+<n> more" tile). Each chip: name, reading, status mark, [progress bar] memory bar, "<percent>%" + "<correct>/<attempts>". Tapping opens ItemSheet.
    - empty "now" group: [text] "Nothing needs you right now."
    - "now" group also: [button] "Review all <n> →".
- [card] ProjectionCard "If you stop reviewing" (when present): [text] sentence; [chart] recall-decay line chart w/ "forgotten below 50%" reference line; [list] legend rows "<percent>% now · slips in <n> days"; [text] foot "Estimate from each item's last review and its review gap. One review resets the curve."
- [card] RaceCard "This app vs a fixed course" (when present): [button] "How this works →"; [chart] two-line race chart + legend "This app: <n> of <n>" / "Fixed course: <n> of <n>"; [text] foot estimate line.
- Desktop vs phone: race chart narrower on phones (behaviour only, same elements).

### 2a. Memory — empty state

- [card] "Nothing here yet": [heading] h2 "Nothing here yet"; [text] "Finish your first practice session and every item you meet will show up here, with what it needs from you."; [button] "Start practising →". (No "How it works" badge.)

### 2b. Memory — ItemSheet (item card, tap an item) [modal/sheet]

`memory.tsx` ItemSheetBody. Also opened from Topic detail and Accuracy.

- [heading] item name + reading; [text] topic name; [badge] status badge.
- optional [card] outcome panel (when opened from practice): "This answer" + ghost "<If right/If missed>".
- [card] WhyBlock "Because → So the app" picture pair.
- [list] stats grid: "Memory now" "<percent>%"; "Next review" "<day>/Today/Overdue <n> days"; "Right" "<correct> of <attempts>"; "Answers" "<n>".
- [card] SpeedBlock "Speed": Usual/Fastest/Slowest "<n> s", [chart] bar strip, [text] "<n> fast · <n> right · <n> slow · <n> wrong" (empty: "No timed answers yet. Speed appears after your first answer.").
- [heading] "Memory over time" + [chart] memory-estimate graph w/ legend + caption.
- [heading] "History" + [list] answer-history dots with gaps.
- [button] "Practise <topic> →" and [button] "How is this worked out?" (hidden when `actions=false`, e.g. from Accuracy/Habits).

### 2c. Memory — "All items" table modal [modal/sheet]

- [heading] h3 "All <n> items".
- [chips] filter row: "All", "Needs you now", "Coming up", "Holding strong" (each + count).
- [chips] sort row: label "Sort:" + "Weakest" / "Most missed" / "By topic"; [text] sort hint.
- [table] columns "Item" / "Status" / "Memory" / "Right"; rows tappable (open ItemSheet); "By topic" inserts topic header rows.
- [button] "Show all <n>" / "Show fewer" when >10 rows. Empty: [text] "Nothing in this group."

### 2d. Memory — engine walkthrough [modal/sheet]

StepModal, 5 steps (Grading / Next gap / Memory estimate / Session mix / The check): [text] "Step <i> of 5", [chart] progress dots, [heading] step title, body with formulas/examples, [button] prev/next ("<short> →", final "Done").

---

### 3. Topics — loaded (`/progress/topics`)

`TopicsPage.tsx` in the shared frame.

- Frame: back "← Home"; h1 "Topics".
- [card] VerdictCard with `verdictVisual` = TopicsProgress: big "<n> of <total> mastered"; meta "<n> opened" / "<n> ahead"; [chart] 27-cell progress grid. ⓘ explain: "Each badge is one topic…" + [list] legend of 4 real badges ("Mastered", "<status>", "Not opened", "<n> due").
- [list] "All topics" (span-all): three groups, each with [heading] face (あ/ア/語) + name "Hiragana"/"Katakana"/"Vocabulary", optional [badge] "<n> due", count "<mastered>/<total>":
  - [badge] grid of TopicBadge — each a [button] with mastery ring medal (+ due dot) and short topic name; opens Topic detail.
- [disclosure] "How we work this out" — method on mastered/opened/due.
- Empty: no dedicated empty-state string; groups with no items are hidden, so a brand-new learner still sees the three group headers with "0/<total>".

---

### 4. Topic detail (`/progress/topics/:skillId`)

`TopicDetailPage.tsx`. Own `pillar topic-page` layout (not PillarLayout).

- [link] back "← Topics" (or "← Practice" when reached from Practice).
- Header: [badge] topic medal (lg); [text] eyebrow "Topic"; [heading] h1 "<topicName>"; [text] meta: [badge] status chip "<status>"/"New lesson", "<percent>% remembered", seen line e.g. "<seen> of <total> seen · <n> due" / "All <total> seen · nothing due".
- [disclosure] ⓘ info button: "Your mastery of <topic>, item by item." + per-item ring legend + "Press Practise. The app chooses the items and the order."
- [button] primary CTA "Resume your session →" (if a session is open) else "Start the lesson →" / "Practise →"; when a session is open, [text] note "You have a session in progress… Resuming keeps your place; starting this topic would replace it."
- [list] "Items" section: [heading] h2 "Items" + "<total> items"; [list] item tiles — each tile: name, due dot, reading/topic, [progress bar] recall bar, "<percent>%"+"recall" or "New". Seen items are [button] (open ItemSheet); unseen are plain tiles.
  - loading: skeleton tiles. error: [text] "Could not load the items in this topic."
- [modal/sheet] tapping a seen tile opens the shared ItemSheet (see 2b).
- Not-found state: [text] "That topic doesn't exist."

---

### 5. Accuracy — ready (`/progress/accuracy`)

`AccuracyPage.tsx`. Own `dash pillar acc-page` layout (not PillarLayout), but same back link + title + ⓘ pattern.

- [link] back "← Home"; header row: [heading] h1 "Accuracy & speed"; [button] "ⓘ How it works".
- [card] hero "Accuracy over time":
  - [text] eyebrow "ACCURACY · LAST <n> DAYS · <n> ANSWERS"; [disclosure] ⓘ "How accuracy is measured".
  - [text] big "<percent>%"; [badge] band chip "ON TRACK"/"WATCH"/"NEEDS WORK"; optional [badge] "early"; [badge] delta "↑/↓ <n> pts".
  - [text] sub line (distance to on-track · comparison window).
  - [chart] line chart of daily accuracy, dashed "on track <n>%" reference line, shaded window; [text] note "Tap a point for that day's sessions and misses." (or [text] "The line starts after two days of practice. One day is a point, not a trend.")
  - [disclosure] "Every day in this line ▾" → [list] per-day rows (tappable): "<d/m>" + "<n> answered" + "<correct> of <answered> right · <percent>%".
  - [text] stat row: "Median <n>s", "Quick <percent>%", "<n> of <n> days above the line", "All-time <percent>% · <n> answers".
- [card] "What's costing you": [text] eyebrow "WHAT'S COSTING YOU" + "LAST <n> DAYS · <n> MISSES".
  - up to five [list] cause rows (each shown only when count>0), with count/delta, title, sub, ⓘ, evidence chips/faces, and a "+<n> more" [disclosure]:
    - "Look-alike pairs", "Forgotten", "Slow, not wrong", "Careless", "Still learning".
  - each expanded row: [list] items/pairs with meta; tapping a face/item opens ItemSheet (actions hidden).
- [modal/sheet] tapping a chart point opens HabitDaySheet for that day (see 6b).
- [modal/sheet] "How it works" StepModal walkthrough.

### 5a. Accuracy — not ready / no misses

- not ready: [text] "Answer a few questions and the causes appear here." or "<n> answers in this window so far. The breakdown appears after 10, so one bad round cannot define you."
- ready, zero misses: [text] "Nothing was wrong in this window. The one thing left to watch is speed."
- Error: [text] "Could not load this page."

### 5b. Accuracy — day sheet (from a chart point)

Reuses HabitDaySheet — see 6b.

---

### 6. Habits — loaded (`/progress/habits`)

`HabitsPage.tsx` in the shared frame, `verdictLayout="split"`.

- Frame: back "← Home"; h1 "Habits"; [badge] streak pill beside title: flame + "<n>-day streak" or "No streak yet".
- [card] VerdictCard with `verdictVisual` = MonthCalendar (beside the text on wide screens):
  - [calendar] month grid; head: [button] "‹" prev / [button] "›" next month, [heading] month label, [text] "Less ▢▢▢▢ More" legend; weekday row "M T W T F S S"; day cells coloured by volume, future disabled, tappable (open day sheet).
  - [text] summary "<n> questions · <n> days · <percent>% right" (or "No practice this month.").
- [disclosure] "How we work this out" — streak/calendar buckets/sessions method.
- [disclosure] "Show details" → LearningHistory (last 30), in Details drawer.
- [modal/sheet] tapping a day opens HabitDaySheet (see 6b).

### 6a. Habits — empty / error

- A month with no practice shows the calendar + [text] "No practice this month." (no separate page-level empty state).
- Error: [text] "Could not load this page."

### 6b. Habits — day detail sheet [modal/sheet] (also used by Accuracy)

`habits.tsx` HabitDaySheet — one modal, stacked views (Day → Session/Topic → Item) with [button] "← Day/Session/Topic" back.

- Day view: [text] eyebrow "Day detail" + [heading] full date; [list] stats "<n> questions" / "<percent>% right" / "<n> min active" / "<n> new · <n> reviews".
  - [heading] "Sessions" + [list] session buttons ("Mixed session"/"<topic>" + start/active/asked/right cells).
  - [heading] "Topics" + [list] topic buttons (name, [progress bar], "<n> Q", "<percent>%").
  - [heading] "Missed" + [list] missed-item rows "<item>" + topic + "<n>×".
  - empty day: [text] "No answers on this day. The calendar square is empty for the same reason."
- Session view: stats cells + [heading] "<n> questions · in order" + [list] ordered question rows (right/wrong mark, prompt, "you chose <x> · answer <y>", time).
- Topic view: stats cells + [heading] "Questions · in order" + [list] + [link] "Open the topic →".
- Item view: embedded ItemSheetBody (see 2b), actions hidden.
- Not-found fallbacks: [text] "That session is not in this day." / "That topic is not in this day." / "This item is no longer in your deck."

---

### Notes / uncertainty

- Verdict `headline`, `meaning`, `comparison`, status word, and the `action` button label on every pillar are server-supplied, so only the slot (not the text) is fixed.
- The Accuracy "How it works" walkthrough content (BandScale/CauseMix steps) was only partially read (file truncated); the step modal frame and the five cause rows are confirmed, the exact per-step walkthrough strings were not fully inventoried.
- Topics page has no explicit empty-state string in the JSX; the "0/<total>" behaviour was inferred from the group-rendering logic rather than from a visible message.

## Educator screens -- element inventory

Source: `client/src/pages/EducatorPage.tsx` (route `/educator`), with
`ReadoutCard`/`ReadoutGrid`/`InstrumentBar`/`InstrumentMatrix`/`InstrumentSpark` from
`client/src/components/ui/index.tsx`, `DownloadCsvButton`
(`client/src/components/DownloadCsvButton.tsx`) and `MetricCard`
(`client/src/components/MetricCard.tsx`).

The whole page is wrapped in the app shell top bar (Home, Practice, Topics, Profile,
Educator) which is not re-described here. The page root is `<div class="dash educator
class-review">`. The class header and the CSV button render in every non-trivial state;
below the header the page shows EITHER the class overview (default) OR a single learner
detail (when a row is tapped).

---

### Class overview -- full page

- [heading] header region (`<header>`)
  - [text] eyebrow "Class review"
  - [heading] "Class <classCode>" (h1)
  - [text] summary line: "<n> learner(s) · <period> · <segment label>" where period is
    one of "1 week" / "4 weeks" / "Term"; appends " · small sample: read as description"
    when the overview is flagged small-sample
  - [button] "Download class answers (CSV)" (DownloadCsvButton; icon + label; shows
    "Preparing…" while busy; inline [text] error on failure)
- [card] deck region, aria-label "Where the class stands"
  - [text] deck heading "Where the class stands"
  - [card] four ReadoutCards in a ReadoutGrid, each: index ("01"-"04"), name, a status
    badge ("Act"/"Watch"/"Good"/"New"), big value + denominator, unit, qualifier, an
    instrument, and an arrow (each card is a button that scrolls to its section):
    - [card] "01" "Memory" -- value = strong+fading, denom "/<items>", unit "holding",
      qualifier "<n> at risk" or "nothing at risk"; instrument [chart] InstrumentBar (ok/warn/risk)
    - [card] "02" "Topics" -- value = opened, denom "/<total>", unit "opened",
      qualifier "<n> mastered"; instrument [chart] InstrumentMatrix
    - [card] "03" "Accuracy" -- value = percent or "–", denom "%", unit "right",
      qualifier "<n> weak at <topic>" or "no weak topic"; instrument [chart] InstrumentSpark (weekly accuracy line)
    - [card] "04" "Consistency" -- value = median active days or "–", denom "/7",
      unit "days", qualifier "<n> of <m> practised"; instrument [chart] InstrumentBar
- [segmented control] controls region
  - [segmented control] "Period" -- three buttons "1 week" / "4 weeks" / "Term"
    (role=group, aria-pressed on the active one)
  - [select] "Segment" -- options "<segment label> (<n>)" per segment
- [card] section "01 Memory", tag "Items, not answers"
  - [text] empty: "Nobody in this segment has reviewed an item yet." (when 0 items); else:
  - [list] four cells: "<n> strong", "<n> fading", "<n> at risk", "<n> due now"
  - [text] footnote "<n> of <m> learners have reviewed items. Bands use the same
    retention estimate as the Memory page."
- [card] section "02 Topics", tag "By wrong share"
  - [table] stuck-topics table (or [text] empty "No answers in this window.")
    - columns: "Topic", "Wrong" (% badge), "Answers", "Learners" ("<n> of <m>"),
      "vs prior" (signed pts delta)
  - [heading] sub "Question type"
    - [chart] horizontal bars per question type (labels "Multiple choice", "Listening",
      "Look-alike", "Build the word", "Type the answer", "Unclassified"), each with a
      wrong-share % bar and an answer count; or [text] empty "No answers to compare."
  - [heading] sub "Stage flow"
    - [list] four tight cells: "<n> moved up", "<n> stayed", "<n> moved down", "<n> not started"
    - [text] footnote "<percent>% of answers were new content · <n> reviewing only."
- [card] section "03 Accuracy", tag "A setpoint, shown small"
  - [list] four cells: "<percent>% right", "<signed> vs prior", "<n> under 50%", "<n> 85% or more"
  - [card] MetricCard "Participation and accuracy"
    - [text] sentence "Bars: learners who answered. Line: accuracy. A week with no
      answers is a gap, not a zero."
    - [chart] ComposedChart: bars "Learners" (active learners per week) + line
      "Accuracy %"; x-axis = weeks ("w/c <day mon>"), dual y-axes
  - [heading] sub "The spread"
    - [text] "Each learner's own accuracy, so one heavy user cannot carry the class figure."
    - [list] four tight cells: "<n> under 50", "<n> 50–69", "<n> 70–84", "<n> 85+"
    - [text] footnote "<n> learner(s) had fewer than 5 answers and are not banded.
      Accuracy sits near 70-80% by design: the engine serves items at the edge."
- [card] section "04 Consistency", tag "Last 7 days"
  - [list] four cells: "<n>/<m> practised", "<n> median days /7", "<n> lapsed 14d+",
    "<n> sessions each"
  - [chart] seven-day activity bars (`class-days`, role=img, aria-label "Learners active
    on each of the last seven days"); each bar titled "<n> learners on <date>", labelled
    with a narrow weekday initial
  - [text] footnote "<n> answers, <percent>% from the two busiest learners; median
    session <n> min. Answers are a denominator, never a headline."
- [card] section "Who needs what?", tag "Tap a row"
  - [table] per-learner table (clickable rows; or [text] empty "No learners match this segment.")
    - columns: "Learner" (pseudonym), "Last active" ("<n>d ago" / "never"), "Sessions",
      "Answers", "Accuracy" ("<percent>%" / "–"), "Gain" (signed pts), "Stage",
      "Due" (backlog count), "Flag" (badge), and a final [button] "Open →" per row
    - [badge] Flag values: "Lapsed", "Reviewing only", "Needs work", "Coasting", "New", "On track"
  - [text] footnote "Pseudonyms are stable for the term and derived one-way from the
    account id. No names or emails are shown; item-level detail opens one learner at a time."
- [text] privacy line "No names or emails reach this page. Per-learner detail is visible
  to you as the class's educator, and only one learner is loaded at a time."

Note: on phone the chart height drops (260→200) and the tables use `data-label` for a
stacked/card layout; element set is otherwise the same.

---

### Learner detail -- opened by tapping a table row

Replaces the overview body (the header + CSV button above stay). Root `<section
class="class-learner" id="learner-view">`.

- [link]/[button] "← Back to the class" (link-styled button; clears selection)
- [text] learner id / pseudonym (`<pseudonym>`)
- [badge] flag badge: one of "Lapsed", "Reviewing only", "Needs work", "Coasting",
  "New", "On track"
- [text] meta: "<stage label> · last active <n>d ago" (or "never active"); stage labels
  are "Not started", "Getting started", "Building foundations", "Core practice",
  "Mostly reviewing", "Expanding"
- [text] loading "Reading <pseudonym>…" / [text] error "Could not read <pseudonym>."
- [text] summary sentence (`<sentence>`, dynamic)
- [card] four ReadoutCards (ReadoutGrid), each a button scrolling to its section:
  - [card] "01" "Memory" -- value = strong+fading, denom "/<items>", unit "holding",
    qualifier "<n> at risk" or "nothing at risk"; [chart] InstrumentBar
  - [card] "02" "Topics" -- value = practised count, denom "/<total>", unit "practised",
    qualifier "<n> mastered"; [chart] InstrumentMatrix
  - [card] "03" "Accuracy" -- value = percent or "–", denom "%", unit "right",
    qualifier "<n.n>s typical" or "no timing"; [chart] InstrumentBar
  - [card] "04" "Consistency" -- value = active days, denom "/7", unit "days",
    qualifier "<n> sessions"; [chart] InstrumentBar
- [card] section "02 Topics", tag "Tap for the words"
  - [text] empty "No topics started yet."; else:
  - [list] topic list; each row is a [disclosure] button (aria-expanded):
    - [text] topic name
    - [badge] status (e.g. "weak", "mastered", stage words with "_" → space)
    - [text] meta "<percent>% right · <n> answers"
    - [text] "<percent>% mastery"
    - [text] caret "+" / "−"
    - [disclosure] expanded body:
      - [text] "<n> wrong of <n> in this window · <percent>% mastery"
      - [list] missed questions (or [text] "No wrong answers here in this window.");
        each: [text] prompt (`<prompt>`) + [text] "<n>/<n> wrong"
- [card] pillar grid (three cards side by side on desktop):
  - [card] section "01 Memory"
    - [list] four cells: "<n> strong", "<n> fading", "<n> at risk", "<n> due now"
    - [text] footnote "Same retention estimate as the Memory page; <n> items seen."
  - [card] section "03 Accuracy"
    - [list] four cells: "<percent>% right", "<signed> vs prior", "<n.n>s median",
      "<n> abandoned"
    - [text] footnote "Accuracy is the engine's setpoint, not the learning outcome."
  - [card] section "04 Consistency"
    - [list] four cells: "<n>/7 days active", "<n> sessions", "<n> abandoned",
      "<n>d last active" (or "never")

Note: no desktop/phone text difference; `class-pillar-grid` reflows from a row to a
column on phone.

---

### Empty and error states

These are whole-page replacements that render INSTEAD of everything above (the app-shell
top bar still shows). Each is a single centered paragraph.

- [text] while loading the account: "Loading…" (muted)
- [text] not an educator account: "This page is for educators." (muted)
- [text] no class linked: "No class is linked to your account yet. Ask an admin to set
  one." (muted) -- primary "no class" empty state
- [text] while loading the class: "Reading class <classCode>…" (muted)
- [text] class load error: "Could not load class <classCode>." (error style)

Within the loaded overview (not full-page), per-region empty/small states:

- [text] small-sample note: appended to the header summary line as " · small sample:
  read as description"
- [text] empty Memory segment: "Nobody in this segment has reviewed an item yet."
- [text] empty Topics window: "No answers in this window."
- [text] empty question-type: "No answers to compare."
- [text] empty per-learner table: "No learners match this segment."
- [text] empty topic list (learner detail): "No topics started yet."
- [text] empty missed-questions (learner detail): "No wrong answers here in this window."
- [text] CSV download failure: inline error text next to the button (message from the
  thrown error, or "Download failed.")
