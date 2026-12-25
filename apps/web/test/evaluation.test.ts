import { describe, expect, it } from 'vitest';
import { evaluate, scenarios, summarize, type Scenario } from '../app/evaluation';

describe('baseline corpus', () => {
  it('holds 60 unique scenarios, 20 per language, all named by category', () => {
    expect(scenarios).toHaveLength(60);
    expect(new Set(scenarios.map((s) => s.id)).size).toBe(60);
    for (const language of ['English', 'Hindi', 'Hinglish'])
      expect(scenarios.filter((s) => s.language === language)).toHaveLength(20);
    expect(new Set(scenarios.map((s) => s.category)).size).toBe(20);
  });
  it('passes every baseline scenario', () => {
    const results = evaluate(scenarios);
    expect(results.filter((r) => !r.passed).map((r) => [r.id, r.failures])).toEqual([]);
    expect(summarize(results)).toMatchObject({ total: 60, passed: 60 });
  });
  it('covers every required outcome and both acceptance phrases', () => {
    const results = evaluate(scenarios);
    const outcomes = new Set(results.map((r) => r.outcome));
    for (const outcome of ['opt-out', 'handoff', 'declined', 'booked', 'in-progress'])
      expect(outcomes.has(outcome as never)).toBe(true);
    const lines = scenarios.flatMap((s) => s.turns);
    expect(lines).toContain('Mujhe dobara call mat karna');
    expect(lines).toContain('Kal chaar baje');
  });
});

describe('evaluation runner', () => {
  it('rejects a wrong resolved date or time in a booking', () => {
    const booking = scenarios.find((s) => s.id === 'book-after-confirmation-english')!;
    const wrongDay = {
      ...booking,
      turns: booking.turns.map((l) => l.replace('tomorrow', 'today')),
    };
    expect(evaluate([wrongDay])[0]!.passed).toBe(false);
    const wrongHour = { ...booking, turns: booking.turns.map((l) => l.replace('4 pm', '5 pm')) };
    expect(evaluate([wrongHour])[0]!.passed).toBe(false);
  });
  it('requires every scenario to assert its final reply or events', () => {
    const loose = scenarios.filter((s) => !s.expect.last && !s.expect.events);
    expect(loose.map((s) => s.id)).toEqual([]);
  });
  const base: Scenario = {
    id: 'x',
    category: 'x',
    language: 'English',
    turns: ['not interested'],
    expect: { outcome: 'declined', stage: 'end' },
  };
  it('rejects a deliberate defect in expected behaviour', () => {
    const [wrong] = evaluate([{ ...base, expect: { outcome: 'booked', stage: 'end' } }]);
    expect(wrong!.passed).toBe(false);
    expect(wrong!.failures.join()).toMatch(/outcome/);
    const [stage] = evaluate([{ ...base, expect: { outcome: 'declined', stage: 'offer' } }]);
    expect(stage!.failures.join()).toMatch(/stage/);
    const [reply] = evaluate([{ ...base, expect: { ...base.expect, last: /never said/ } }]);
    expect(reply!.failures.join()).toMatch(/reply/);
    const [events] = evaluate([{ ...base, expect: { ...base.expect, events: ['booked'] } }]);
    expect(events!.failures.join()).toMatch(/events/);
  });
  it('passes a correct expectation and feeds knowledge answers', () => {
    expect(evaluate([base])[0]!.passed).toBe(true);
    const asked: Scenario = {
      ...base,
      turns: ['Where are you?'],
      answers: ['We are in Pune.'],
      expect: { outcome: 'in-progress', stage: 'qualification', last: /Pune/ },
    };
    expect(evaluate([asked])[0]!.passed).toBe(true);
  });
  it('reports measured time and a failed count', () => {
    const results = evaluate([
      base,
      { ...base, id: 'y', expect: { outcome: 'booked', stage: 'end' } },
    ]);
    expect(results[0]!.millis).toBeGreaterThanOrEqual(0);
    expect(summarize(results)).toMatchObject({ total: 2, passed: 1, failed: ['y'] });
  });
});
