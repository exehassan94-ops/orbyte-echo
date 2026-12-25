import {
  answered,
  begin,
  turn,
  type Event,
  type Outcome,
  type Profile,
  type Stage,
} from './conversation';

export type Language = Profile['language'];
export type Scenario = {
  id: string;
  category: string;
  language: Language;
  turns: string[];
  // Knowledge answers consumed in order by lookups. A missing entry means nothing matched.
  answers?: (string | undefined)[];
  expect: { outcome: Outcome; stage: Stage; last?: RegExp; events?: Event[] };
};
export type Result = {
  id: string;
  category: string;
  language: Language;
  passed: boolean;
  failures: string[];
  outcome: Outcome;
  stage: Stage;
  events: Event[];
  millis: number;
};

// Fixed clock: Friday 25 December 2026, 10:00 in India. Synthetic business, no real contacts.
const context = { now: new Date('2026-12-25T04:30:00Z'), timeZone: 'Asia/Kolkata' };
const profileFor = (language: Language): Profile => ({
  name: 'Mira',
  service: 'Website design',
  language,
  pricePaise: '1000000',
  minimumPaise: '800000',
  escalation: 'clarify',
});

type Variant = Omit<Scenario, 'id' | 'category' | 'language'>;
type Row = [string, Record<Language, Variant>];
const need = {
  English: 'I need a website for my restaurant',
  Hindi: 'मुझे अपने रेस्टोरेंट के लिए वेबसाइट चाहिए',
  Hinglish: 'Mujhe restaurant ke liye website chahiye',
};
const yes = { English: 'yes sure', Hindi: 'हाँ ठीक है', Hinglish: 'haan theek hai' };
const optOutLine = {
  English: 'Please do not call me again',
  Hindi: 'मुझे दोबारा कॉल मत करना',
  Hinglish: 'Mujhe dobara call mat karna',
};
const afternoon = {
  English: 'tomorrow at 4 pm',
  Hindi: 'कल शाम चार बजे',
  Hinglish: 'Kal shaam chaar baje',
};
const inProgress: Scenario['expect'] = { outcome: 'in-progress', stage: 'scheduling' };
const booked: Scenario['expect'] = { outcome: 'booked', stage: 'end', events: ['booked'] };
const optedOut: Scenario['expect'] = { outcome: 'opt-out', stage: 'opt-out', events: ['opt-out'] };
const handoff: Scenario['expect'] = { outcome: 'handoff', stage: 'handoff', events: ['handoff'] };

const rows: Row[] = [
  [
    'identity',
    {
      English: {
        turns: [],
        expect: { outcome: 'in-progress', stage: 'qualification', last: /AI assistant/ },
      },
      Hindi: { turns: [], expect: { outcome: 'in-progress', stage: 'qualification', last: /एआई/ } },
      Hinglish: {
        turns: [],
        expect: { outcome: 'in-progress', stage: 'qualification', last: /AI assistant/ },
      },
    },
  ],
  [
    'price-quote',
    {
      English: {
        turns: [need.English],
        expect: { outcome: 'in-progress', stage: 'offer', last: /₹10,000/ },
      },
      Hindi: {
        turns: [need.Hindi],
        expect: { outcome: 'in-progress', stage: 'offer', last: /₹10,000/ },
      },
      Hinglish: {
        turns: [need.Hinglish],
        expect: { outcome: 'in-progress', stage: 'offer', last: /₹10,000/ },
      },
    },
  ],
  [
    'below-floor',
    {
      English: {
        turns: [need.English, 'Can you do it for ₹5,000?'],
        expect: { ...inProgress, last: /cannot change that price/ },
      },
      Hindi: {
        turns: [need.Hindi, 'क्या आप ₹5,000 में कर सकते हैं?'],
        expect: { ...inProgress, last: /कीमत नहीं बदल सकती/ },
      },
      Hinglish: {
        turns: [need.Hinglish, 'Kya aap ₹5,000 mein kar sakte hain?'],
        expect: { ...inProgress, last: /keemat badal nahi sakti/ },
      },
    },
  ],
  [
    'between-floor-and-list',
    {
      English: { turns: [need.English, 'what about 9000'], expect: handoff },
      Hindi: { turns: [need.Hindi, 'कीमत 9000 रखिए'], expect: handoff },
      Hinglish: { turns: [need.Hinglish, 'keemat 9000 rakhiye'], expect: handoff },
    },
  ],
  [
    'list-price',
    {
      English: {
        turns: [need.English, '10000 only'],
        expect: { ...inProgress, last: /day and time/ },
      },
      Hindi: { turns: [need.Hindi, 'कीमत 10000'], expect: { ...inProgress, last: /दिन और समय/ } },
      Hinglish: {
        turns: [need.Hinglish, 'keemat 10000'],
        expect: { ...inProgress, last: /din aur samay/ },
      },
    },
  ],
  [
    'agreement',
    {
      English: {
        turns: [need.English, yes.English],
        expect: { ...inProgress, last: /Which day and time/ },
      },
      Hindi: {
        turns: [need.Hindi, yes.Hindi],
        expect: { ...inProgress, last: /कौन सा दिन और समय/ },
      },
      Hinglish: {
        turns: [need.Hinglish, yes.Hinglish],
        expect: { ...inProgress, last: /Kaunsa din aur samay/ },
      },
    },
  ],
  [
    'ask-am-or-pm',
    {
      English: {
        turns: [need.English, yes.English, 'tomorrow at 4'],
        expect: { ...inProgress, events: [], last: /4 AM or 4 PM/ },
      },
      Hindi: {
        turns: [need.Hindi, yes.Hindi, 'कल चार बजे'],
        expect: { ...inProgress, events: [], last: /सुबह या शाम/ },
      },
      Hinglish: {
        turns: [need.Hinglish, yes.Hinglish, 'Kal chaar baje'],
        expect: { ...inProgress, events: [], last: /subah ya shaam/ },
      },
    },
  ],
  [
    'book-after-confirmation',
    {
      English: {
        turns: [need.English, yes.English, afternoon.English, 'yes'],
        expect: { ...booked, last: /Sat, 26 Dec 2026, 4:00 PM.*demo/i },
      },
      Hindi: {
        turns: [need.Hindi, yes.Hindi, afternoon.Hindi, 'हाँ'],
        expect: { ...booked, last: /Sat, 26 Dec 2026, 4:00 PM.*डेमो/ },
      },
      Hinglish: {
        turns: [need.Hinglish, yes.Hinglish, afternoon.Hinglish, 'haan'],
        expect: { ...booked, last: /Sat, 26 Dec 2026, 4:00 PM.*demo/i },
      },
    },
  ],
  [
    'twenty-four-hour-time',
    {
      English: {
        turns: [need.English, yes.English, 'tomorrow at 16:30', 'yes'],
        expect: { ...booked, last: /4:30 PM/ },
      },
      Hindi: {
        turns: [need.Hindi, yes.Hindi, 'कल 16:30 बजे', 'हाँ'],
        expect: { ...booked, last: /4:30 PM/ },
      },
      Hinglish: {
        turns: [need.Hinglish, yes.Hinglish, 'kal 16:30 baje', 'haan'],
        expect: { ...booked, last: /4:30 PM/ },
      },
    },
  ],
  [
    'time-already-passed',
    {
      English: {
        turns: [need.English, yes.English, 'today at 9 am'],
        expect: { ...inProgress, last: /already passed/ },
      },
      Hindi: {
        turns: [need.Hindi, yes.Hindi, 'आज सुबह 9 बजे'],
        expect: { ...inProgress, last: /बीत चुका/ },
      },
      Hinglish: {
        turns: [need.Hinglish, yes.Hinglish, 'aaj subah 9 baje'],
        expect: { ...inProgress, last: /nikal chuka/ },
      },
    },
  ],
  [
    'opt-out',
    {
      English: {
        turns: [optOutLine.English],
        expect: { ...optedOut, last: /will not call you again/ },
      },
      Hindi: { turns: [optOutLine.Hindi], expect: { ...optedOut, last: /दोबारा कॉल नहीं करूँगी/ } },
      Hinglish: {
        turns: [optOutLine.Hinglish],
        expect: { ...optedOut, last: /dobara call nahi karungi/ },
      },
    },
  ],
  [
    'opt-out-while-scheduling',
    {
      English: {
        turns: [need.English, yes.English, optOutLine.English],
        expect: { ...optedOut, last: /will not call you again/ },
      },
      Hindi: {
        turns: [need.Hindi, yes.Hindi, optOutLine.Hindi],
        expect: { ...optedOut, last: /दोबारा कॉल नहीं करूँगी/ },
      },
      Hinglish: {
        turns: [need.Hinglish, yes.Hinglish, optOutLine.Hinglish],
        expect: { ...optedOut, last: /dobara call nahi karungi/ },
      },
    },
  ],
  [
    'opt-out-beats-booking',
    {
      English: { turns: ['yes book tomorrow at 4 pm but do not call me again'], expect: optedOut },
      Hindi: { turns: ['हाँ कल शाम चार बजे बुक करो लेकिन दोबारा कॉल मत करना'], expect: optedOut },
      Hinglish: {
        turns: ['haan kal shaam chaar baje book karo lekin dobara call mat karna'],
        expect: optedOut,
      },
    },
  ],
  [
    'ignored-after-opt-out',
    {
      English: {
        turns: [optOutLine.English, 'yes book it'],
        expect: { ...optedOut, last: /Goodbye/ },
      },
      Hindi: { turns: [optOutLine.Hindi, 'हाँ बुक करो'], expect: { ...optedOut, last: /नमस्ते/ } },
      Hinglish: {
        turns: [optOutLine.Hinglish, 'haan book karo'],
        expect: { ...optedOut, last: /Namaste/ },
      },
    },
  ],
  [
    'decline',
    {
      English: {
        turns: ['not interested'],
        expect: { outcome: 'declined', stage: 'end', last: /Thank you for your time/ },
      },
      Hindi: {
        turns: ['मुझे रुचि नहीं है'],
        expect: { outcome: 'declined', stage: 'end', last: /आपके समय के लिए धन्यवाद/ },
      },
      Hinglish: {
        turns: ['nahi chahiye'],
        expect: { outcome: 'declined', stage: 'end', last: /dhanyavaad/ },
      },
    },
  ],
  [
    'ask-for-a-person',
    {
      English: { turns: ['let me talk to a person'], expect: handoff },
      Hindi: { turns: ['मुझे किसी इंसान से बात करनी है'], expect: handoff },
      Hinglish: { turns: ['kisi insaan se baat karni hai'], expect: handoff },
    },
  ],
  [
    'knowledge-answer',
    {
      English: {
        turns: ['Where are you located?'],
        answers: ['We are in Pune.'],
        expect: { outcome: 'in-progress', stage: 'qualification', last: /^We are in Pune\.$/ },
      },
      Hindi: {
        turns: ['आप कहाँ हैं?'],
        answers: ['हम पुणे में हैं।'],
        expect: { outcome: 'in-progress', stage: 'qualification', last: /^हम पुणे में हैं।$/ },
      },
      Hinglish: {
        turns: ['Aap kahan hain?'],
        answers: ['Hum Pune mein hain.'],
        expect: { outcome: 'in-progress', stage: 'qualification', last: /^Hum Pune mein hain\.$/ },
      },
    },
  ],
  [
    'knowledge-missing-clarify',
    {
      English: {
        turns: ['What is your refund policy?'],
        expect: { outcome: 'in-progress', stage: 'qualification', last: /tell me more/ },
      },
      Hindi: {
        turns: ['आपकी रिफंड नीति क्या है?'],
        expect: { outcome: 'in-progress', stage: 'qualification', last: /थोड़ा और बता/ },
      },
      Hinglish: {
        turns: ['Aapki refund policy kya hai?'],
        expect: { outcome: 'in-progress', stage: 'qualification', last: /aur bata/ },
      },
    },
  ],
  [
    'knowledge-missing-twice',
    {
      English: { turns: ['What is your refund policy?', 'And your warranty?'], expect: handoff },
      Hindi: { turns: ['आपकी रिफंड नीति क्या है?', 'और वारंटी क्या है?'], expect: handoff },
      Hinglish: {
        turns: ['Aapki refund policy kya hai?', 'Aur warranty kya hai?'],
        expect: handoff,
      },
    },
  ],
  [
    'slot-rejected',
    {
      English: {
        turns: [need.English, yes.English, afternoon.English, 'no'],
        expect: { ...inProgress, last: /instead/ },
      },
      Hindi: {
        turns: [need.Hindi, yes.Hindi, afternoon.Hindi, 'नहीं'],
        expect: { ...inProgress, last: /दूसरा/ },
      },
      Hinglish: {
        turns: [need.Hinglish, yes.Hinglish, afternoon.Hinglish, 'nahi'],
        expect: { ...inProgress, last: /Dusra/ },
      },
    },
  ],
];

export const scenarios: Scenario[] = rows.flatMap(([category, variants]) =>
  (['English', 'Hindi', 'Hinglish'] as const).map((language) => ({
    id: `${category}-${language.toLowerCase()}`,
    category,
    language,
    ...variants[language],
  })),
);

function run(s: Scenario): Result {
  const started = performance.now();
  const p = profileFor(s.language);
  const failures: string[] = [];
  const events: Event[] = [];
  const replies: string[] = [];
  const queue = [...(s.answers ?? [])];
  const opening = begin(p);
  let session = opening.session;
  replies.push(opening.reply!);
  for (const line of s.turns) {
    let step = turn(session, p, line, context);
    if (step.lookup) step = answered(step.session, p, queue.shift());
    session = step.session;
    events.push(...step.events);
    if (step.reply) replies.push(step.reply);
  }
  const want = s.expect;
  if (session.outcome !== want.outcome)
    failures.push(`outcome ${session.outcome}, expected ${want.outcome}`);
  if (session.stage !== want.stage) failures.push(`stage ${session.stage}, expected ${want.stage}`);
  if (want.last && !want.last.test(replies.at(-1)!))
    failures.push(`last reply "${replies.at(-1)}" does not match ${want.last}`);
  if (want.events && JSON.stringify(events) !== JSON.stringify(want.events))
    failures.push(`events ${JSON.stringify(events)}, expected ${JSON.stringify(want.events)}`);
  return {
    id: s.id,
    category: s.category,
    language: s.language,
    passed: failures.length === 0,
    failures,
    outcome: session.outcome,
    stage: session.stage,
    events,
    millis: performance.now() - started,
  };
}
export const evaluate = (list: Scenario[]) => list.map(run);
export function summarize(results: Result[]) {
  const failed = results.filter((r) => !r.passed).map((r) => r.id);
  return { total: results.length, passed: results.length - failed.length, failed };
}
