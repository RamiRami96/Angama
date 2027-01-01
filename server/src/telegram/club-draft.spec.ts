import { nextQuestion, readAnswer, readInterests, type ClubDraft, type Question } from './club-draft.js';
import { texts } from './texts.js';

const NOW = new Date('2030-01-15T10:00:00.000Z'); // 15:00 in Almaty
type Asked = Exclude<Question, 'interestIds'>;
const read = (question: Asked, text: string, draft: ClubDraft = {}) => readAnswer(question, text, draft, NOW);
const answer = (value: ClubDraft) => ({ answer: value });
const problem = (text: string) => ({ problem: text });

describe('readAnswer', () => {
  it.each<[Asked, string, ClubDraft]>([
    ['title', 'abc', { title: 'abc' }],
    ['title', 'a'.repeat(60), { title: 'a'.repeat(60) }],
    ['title', 'Two\nlines', { title: 'Two lines' }],
    ['type', 'game', { type: 'game' }],
    ['description', 'Ten chars!', { description: 'Ten chars!' }],
    ['description', 'Line one\nline two', { description: 'Line one\nline two' }],
    ['durationMin', '90', { durationMin: 90 }],
    ['language', 'Kazakh', { language: 'Kazakh' }],
    ['place', 'online', { place: 'Online' }],
    ['place', 'Abay 10', { place: 'Abay 10' }],
    ['seatsTotal', '2', { seatsTotal: 2 }],
    ['seatsTotal', '30', { seatsTotal: 30 }],
  ])('accepts %s "%s"', (question, text, expected) => {
    expect(read(question, text)).toEqual(answer(expected));
  });

  it.each<[Asked, string]>([
    ['title', 'ab'], ['title', 'a'.repeat(61)],
    ['type', 'party'],
    ['description', 'Too short'], ['description', 'a'.repeat(501)],
    ['durationMin', '45'], ['durationMin', ''],
    ['language', 'Klingon'],
    ['place', 'x'], ['place', 'a'.repeat(101)],
    ['seatsTotal', '1'], ['seatsTotal', '31'], ['seatsTotal', '0'], ['seatsTotal', '-5'], ['seatsTotal', '10.5'],
    ['seatsTotal', '1e1'], ['seatsTotal', 'ten'], ['seatsTotal', ''],
  ])('refuses %s "%s"', (question, text) => {
    expect(read(question, text)).toEqual(problem(texts.hostProblems[question]));
  });

  it('reads a day, a time for that day, or both at once', () => {
    const both = { day: '2030-01-16', startsAt: '2030-01-16T14:00:00.000Z' };

    expect(read('day', '16 Jan 2030')).toEqual(answer({ day: '2030-01-16' }));
    expect(read('day', '16 Jan 2030 19:00')).toEqual(answer(both));
    expect(read('startsAt', '19:00', { day: '2030-01-16' })).toEqual(answer(both));
    expect(read('startsAt', '16 Jan 2030 19:00', { day: '2030-01-15' })).toEqual(answer(both));
  });

  it('takes another day instead of a time, and asks the time again', () => {
    expect(read('startsAt', '17 Jan 2030', { day: '2030-01-16' })).toEqual(answer({ day: '2030-01-17' }));
  });

  it('refuses a date that is unclear or in the past', () => {
    expect(read('day', 'tomorrow')).toEqual(problem(texts.hostProblems.day));
    expect(read('day', '19:00')).toEqual(problem(texts.hostProblems.day));
    expect(read('startsAt', 'evening', { day: '2030-01-16' })).toEqual(problem(texts.hostProblems.startsAt));
    expect(read('day', '14 Jan 2030')).toEqual(problem(texts.dateInPast));
    expect(read('day', '15 Jan 2030 15:00')).toEqual(problem(texts.dateInPast));
    expect(read('startsAt', '14:59', { day: '2030-01-15' })).toEqual(problem(texts.dateInPast));
    expect(read('startsAt', '15:01', { day: '2030-01-15' })).toEqual(answer({ day: '2030-01-15', startsAt: '2030-01-15T10:01:00.000Z' }));
  });
});

describe('readInterests', () => {
  const interests = [{ id: 1, name: 'English' }, { id: 2, name: 'Debate' }];

  it('adds and removes one at a time, and pressing twice does the same as once', () => {
    expect(readInterests('on:2', [1], interests)).toEqual({ chosen: [1, 2] });
    expect(readInterests('on:2', [1, 2], interests)).toEqual({ chosen: [1, 2] });
    expect(readInterests('off:1', [1, 2], interests)).toEqual({ chosen: [2] });
    expect(readInterests('off:1', [2], interests)).toEqual({ chosen: [2] });
  });

  it('ends only with at least one', () => {
    expect(readInterests('done', [1, 2], interests)).toEqual(answer({ interestIds: [1, 2] }));
    expect(readInterests('done', [], interests)).toEqual(problem(texts.chooseInterest));
  });

  it.each(['English', 'on:99', 'on:', ''])('refuses "%s"', (text) => {
    expect(readInterests(text, [1], interests)).toEqual(problem(texts.hostProblems.interestIds));
  });
});

describe('nextQuestion', () => {
  it('is the first one without an answer', () => {
    expect(nextQuestion({})).toBe('title');
    expect(nextQuestion({ title: 'Zebra', type: 'game', description: 'We play' })).toBe('interestIds');
    expect(nextQuestion({ title: 'Zebra', type: 'game', description: 'We play', interestIds: [3], day: '2030-01-16' })).toBe('startsAt');
  });
});
