import { describe, expect, it } from 'vitest';
import {
  CSV_COLUMNS,
  buildAttemptsCsv,
  csvCell,
  shuffled,
  type ExportAttempt,
} from '../src/services/export.service.js';

const at = (userId: string, sessionId: string, extra: Partial<ExportAttempt> = {}): ExportAttempt => ({
  userId,
  sessionId,
  questionId: 'q1',
  skillId: 'hira-vowels',
  conceptId: 'a',
  selected: 'a',
  correct: true,
  responseTimeMs: 1200,
  quality: 5,
  reason: 'new',
  answeredAt: new Date('2026-11-01T09:00:00Z'),
  ...extra,
});

const parse = (csv: string) => csv.trimEnd().split('\r\n').map((l) => l.split(','));

describe('csvCell', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('defuses spreadsheet formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-2')).toBe("'-2");
    expect(csvCell('@sum')).toBe("'@sum");
  });

  it('leaves numbers, booleans and dates alone', () => {
    expect(csvCell(-3)).toBe('-3');
    expect(csvCell(false)).toBe('false');
    expect(csvCell(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05.000Z');
    expect(csvCell(null)).toBe('');
    expect(csvCell('あ')).toBe('あ');
  });
});

describe('buildAttemptsCsv', () => {
  const sessions = [
    { _id: 'S1', strategy: 'adaptive', focusSkillId: null, stage: 'foundation' },
    { _id: 'S2', strategy: 'adaptive', focusSkillId: 'n5-food', stage: 'foundation' },
    { _id: 'S3', strategy: 'static', stage: 'foundation' },
  ];

  it('writes the header and own-data rows with real session ids', () => {
    const rows = parse(buildAttemptsCsv([at('U1', 'S1'), at('U1', 'S2')], sessions, { anonymise: false }));
    expect(rows[0]).toEqual([...CSV_COLUMNS]);
    expect(rows).toHaveLength(3);
    expect(rows[1]![1]).toBe('me');
    expect(rows[1]![0]).toBe('2026-11-01T09:00:00.000Z');
    expect(rows[1]![2]).toBe('S1');
    expect(rows[2]![4]).toBe('n5-food');
  });

  it('replaces learners and sessions with labels when anonymised', () => {
    const csv = buildAttemptsCsv(
      [at('U1', 'S1'), at('U2', 'S3'), at('U1', 'S2'), at('U1', 'S2')],
      sessions,
      { anonymise: true, learnerOrder: ['U2', 'U1'] },
    );
    expect(csv).not.toMatch(/U1|U2|S1|S2|S3/);
    const rows = parse(csv).slice(1);
    expect(rows.map((r) => `${r[1]}/${r[2]}`)).toEqual([
      'learner-2/s1', 'learner-1/s1', 'learner-2/s2', 'learner-2/s2',
    ]);
    expect(rows[1]![3]).toBe('static');
    // Date only, no time of day, in the class file.
    expect(rows.every((r) => r[0] === '2026-11-01')).toBe(true);
  });

  it('writes only the header when there are no attempts', () => {
    expect(parse(buildAttemptsCsv([], [], { anonymise: true, learnerOrder: [] }))).toHaveLength(1);
  });
});

describe('shuffled', () => {
  it('keeps every item and does not mutate the input', () => {
    const input = ['a', 'b', 'c', 'd'];
    const out = shuffled(input, () => 0);
    expect(out.sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(input).toEqual(['a', 'b', 'c', 'd']);
  });
});
