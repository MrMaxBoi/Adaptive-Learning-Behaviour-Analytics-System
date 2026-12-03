import type { ReactNode } from 'react';

/**
 * Plain-language explainers behind each card's ⓘ (NFR-07). Every one has the
 * same three parts, shown in a pop-up: what the card shows, how to read it
 * (optionally with a small real example), and what to do about it.
 */
export interface InfoSpec {
  shows: ReactNode;
  read: ReactNode;
  /** A small visual taken from the card itself, shown under "How to read it". */
  example?: ReactNode;
  todo?: ReactNode;
}

export function isInfoSpec(x: unknown): x is InfoSpec {
  return typeof x === 'object' && x !== null && 'shows' in x && 'read' in x;
}

const Pill = ({ cls, children }: { cls: string; children: ReactNode }) => (
  <span className={`mem-badge ${cls}`}>{children}</span>
);

export const CARD_INFO: Record<string, InfoSpec> = {
  'Where your memory is heading': {
    shows: 'Your weakest items, and how likely you are to remember each one over the next two weeks if you don\'t review it.',
    read: (
      <>
        Each line is one item. Below the dashed line it's <strong>likely forgotten</strong>. The chips say when each one
        crosses that line; "now" means it already has.
      </>
    ),
    todo: 'Review the items marked "now". A review lifts the line back to the top.',
  },
  'Memory strength': {
    shows: 'The average memory estimate of everything you\'ve learned, day by day.',
    read: '100% means you\'d remember all of it, 50% about half. It drifts down between sessions and goes up when you review.',
    todo: 'Keep the line above the dashed 50% mark by reviewing items when they\'re due.',
  },
  Revision: {
    shows: 'How many reviews are planned for today, how many are overdue, and how many answers you\'ve given today.',
    read: (
      <>
        <strong>Overdue</strong> items are past their review day, so they're fading faster than planned.
      </>
    ),
    todo: 'Clear overdue items first: it gives the biggest boost to what you remember.',
  },
  "Every item you've seen": {
    shows: 'Every item you\'ve practised, with its memory estimate, next review and right answers.',
    read: 'Strong is 80% and up, Fading 50 to 79%, At risk under 50%. Right is correct answers out of all your answers.',
    todo: 'Start with the At risk rows.',
  },
  'Items in this topic': {
    shows: 'Every character or word this topic teaches. Faded rows are ones you haven\'t met in practice yet.',
    read: 'Memory is the estimate for right now, Next review is when it comes back, Right is correct out of total answers.',
    todo: 'Practise the topic to meet the faded ones.',
  },
  'Topic journey': {
    shows: 'All the topics in the course, in the order they build on each other.',
    read: '✨ marks a topic you haven\'t opened. The bar is its mastery: green tick mastered, amber developing, red needs work.',
    todo: 'Bring red topics up before opening many new ones.',
  },
  'Mastery over time': {
    shows: 'How sure the app is that you know each topic, on each day you practised it.',
    read: 'Higher is better; 95% counts as mastered. A rising line means the topic is sinking in.',
    todo: 'A flat or falling line means that topic needs more practice.',
  },
  Status: {
    shows: 'Where you stand on this topic as a whole.',
    read: 'Mastery is how sure the app is that you know the topic. Answers right is your share of correct answers here. Items seen is how much of it you\'ve met.',
  },
  Accuracy: {
    shows: 'The share of your answers that were right, overall and on each day you practised.',
    read: 'A dip right after starting a new topic is normal.',
    todo: 'A dip on old topics means they need review.',
  },
  'Response time': {
    shows: 'Your typical time to answer on each day.',
    read: 'Lower means the answers come to you more easily. It usually rises with new topics, then falls as they become familiar.',
  },
  'Accuracy by topic': {
    shows: 'Your share of right answers in each topic you\'ve practised, lowest first.',
    read: 'Shorter bars are the topics you miss most.',
    todo: 'Tap a topic to see which items you miss.',
  },
  'Your hardest items': {
    shows: 'Items you\'ve answered at least twice and still get wrong most often.',
    read: 'The top of the list is the hardest.',
    todo: 'These are the best ones to practise next.',
  },
  Activity: {
    shows: 'Each square is a day; darker means more questions answered. Columns are weeks.',
    read: 'Spread-out squares beat a few dark ones.',
    todo: 'Come back on the days items are due: short, regular sessions work best.',
  },
  'This week': {
    shows: 'Your streak, and your questions and accuracy for the last 7 days.',
    read: 'Streak is days in a row with at least one answer. The arrows compare with the 7 days before.',
  },
  Sessions: {
    shows: 'Your past practice sessions.',
    read: '"On one topic" sessions were started from a single topic; "Mixed" ones draw from every topic you\'ve opened.',
  },

  // Memory page
  'Your items': {
    shows: 'Every character and word you\'ve practised, sorted by what it needs from you.',
    read: (
      <>
        <strong>Needs you now</strong>: due today, overdue, or missed in 2 of your last 3 tries. <strong>Coming up</strong>:
        due within a week. <strong>Holding strong</strong>: not due for over a week. The bar is the memory estimate right now.
      </>
    ),
    example: (
      <span className="info-example-row">
        <Pill cls="st-act">⏰ Due today</Pill>
        <Pill cls="st-act">✖ Missed twice</Pill>
        <Pill cls="st-watch">📅 Due soon</Pill>
        <Pill cls="st-good">✓ Strong</Pill>
      </span>
    ),
    todo: 'Clear the red group first. Tap any item to see its history.',
  },
  'How the app decides what you see': {
    shows: 'The five rules the app runs after every answer, worked through with one of your own items.',
    read: 'Only step 3 (the memory estimate) is an estimate. Everything else is counted from what you did.',
    todo: 'Step through it once to see why items come back when they do.',
  },
  'Every item': {
    shows: 'Every item you\'ve practised in one table.',
    read: 'Gap is how long the app waits before asking again. Ease is how fast that gap grows for this item (step 2 of "How the app decides").',
    todo: 'Use the chips to filter and sort. Tap a row to open the item.',
  },
  'Estimate vs what happened': {
    shows: 'The memory estimate just before each review, next to how often you actually got those reviews right.',
    read: 'If "You got" is higher than "App estimated", the estimate is cautious: you remember more than it assumes.',
  },
};
