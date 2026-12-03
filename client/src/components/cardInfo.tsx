import type { ReactNode } from 'react';

/**
 * Plain-language explainers behind each card's ⓘ button, keyed by card title.
 * One place to edit the wording; no jargon (NFR-07). Each answers: what is
 * this, how to read it, and what to do about it.
 */
export const CARD_INFO: Record<string, ReactNode> = {
  'Where your memory is heading': (
    <>
      <p>Each line is one item, showing how likely you are to remember it over the next two weeks if you don't review it.</p>
      <p>
        Below the dashed line an item is <strong>likely forgotten</strong>. The chips underneath say when each one
        crosses it. "now" means it already has. Reviewing an item lifts its line back to the top.
      </p>
    </>
  ),
  'Memory strength': (
    <>
      <p>
        The average memory strength of everything you've learned, day by day. 100% means you'd remember all of it; 50%
        means about half.
      </p>
      <p>
        It drifts down between sessions as things fade, and goes up when you review. A line that stays above the dashed
        50% mark means your reviews are keeping up.
      </p>
    </>
  ),
  Revision: (
    <>
      <p>
        <strong>Due today</strong> are items the app planned to bring back today. <strong>Overdue</strong> are items
        whose review day has passed, so they're fading faster than planned. <strong>Done today</strong> counts your
        answers today.
      </p>
      <p>Clearing overdue items first gives the biggest boost to what you remember.</p>
    </>
  ),
  'Every item you\'ve seen': (
    <>
      <p>
        <strong>Memory</strong> is how likely you are to remember the item right now: Strong (80%+), Fading (50-79%),
        At risk (under 50%).
      </p>
      <p>
        <strong>Next review</strong> is when the app plans to bring it back. <strong>Right</strong> is correct answers out
        of all your answers for that item.
      </p>
    </>
  ),
  'Items in this topic': (
    <>
      <p>Every character or word this topic teaches. Faded rows are ones you haven't met in practice yet.</p>
      <p>
        <strong>Memory</strong> is how likely you are to remember it now; <strong>Next review</strong> is when it comes
        back; <strong>Right</strong> is correct out of total answers.
      </p>
    </>
  ),
  'Topic journey': (
    <>
      <p>All the topics in the course, in the order they build on each other. ✨ marks a topic you haven't opened yet.</p>
      <p>The bar under each topic is its mastery. Green tick = mastered, red = needs work, amber = developing.</p>
    </>
  ),
  'Mastery over time': (
    <>
      <p>How sure the app is that you know each topic, on each day you practised it. Higher is better; 95% counts as mastered.</p>
      <p>A rising line means the topic is sinking in. A flat or falling line means it needs more practice.</p>
    </>
  ),
  Status: (
    <>
      <p>
        <strong>Mastery</strong> is how sure the app is that you know this topic as a whole. <strong>Answers right</strong>{' '}
        is your share of correct answers here. <strong>Items seen</strong> is how much of the topic you've met so far.
      </p>
    </>
  ),
  Accuracy: (
    <>
      <p>The share of your answers that were right, overall and on each day you practised.</p>
      <p>A dip after starting a new topic is normal. A dip on old topics means they need review.</p>
    </>
  ),
  'Response time': (
    <>
      <p>Your typical time to answer on each day. Lower means the answers come to you more easily.</p>
      <p>It usually rises when you start new topics, then falls as they become familiar.</p>
    </>
  ),
  'Accuracy by topic': (
    <>
      <p>Your share of right answers in each topic you've practised, lowest first. Tap a topic to see which items you miss.</p>
    </>
  ),
  'Your hardest items': (
    <>
      <p>Items you've answered at least twice and still get wrong most often. These are the best ones to practise next.</p>
    </>
  ),
  Activity: (
    <>
      <p>Each square is a day; darker means more questions answered. Columns are weeks.</p>
      <p>Spread-out squares beat a few dark ones: reviews work best when you come back on the day items are due.</p>
    </>
  ),
  'This week': (
    <>
      <p>
        <strong>Streak</strong> is days in a row with at least one answer. <strong>Questions</strong> and{' '}
        <strong>accuracy</strong> cover the last 7 days, with the arrow comparing them to the 7 days before.
      </p>
    </>
  ),
  Sessions: (
    <>
      <p>Your past practice sessions. "On one topic" sessions were started from a single topic; "Mixed" ones draw from every topic you've opened.</p>
    </>
  ),
};
