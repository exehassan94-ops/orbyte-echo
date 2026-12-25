// Deterministic call conversation. No model decides prices, permissions or tools here.
export type Language = 'English' | 'Hindi' | 'Hinglish';
export type Stage =
  'introduction' | 'qualification' | 'offer' | 'scheduling' | 'handoff' | 'opt-out' | 'end';
export type Outcome = 'in-progress' | 'opt-out' | 'handoff' | 'declined' | 'booked' | 'ended';
export type Event = 'opt-out' | 'handoff' | 'booked';
export type Profile = {
  name: string;
  service: string;
  language: Language;
  pricePaise: string;
  minimumPaise: string;
  escalation: 'clarify' | 'handoff';
};
type Slot = {
  day?: number | undefined;
  hour?: number | undefined;
  minute?: number | undefined;
  period?: 'am' | 'pm' | undefined;
  night?: boolean | undefined;
};
export type Session = {
  stage: Stage;
  outcome: Outcome;
  trail: Stage[];
  clarified: boolean;
  slot: Slot;
  confirming: boolean;
};
export type Step = { session: Session; reply?: string; lookup?: string; events: Event[] };
type Context = { now: Date; timeZone: string };

const closed: Stage[] = ['handoff', 'opt-out', 'end'];
const letters = '\\p{L}\\p{M}\\p{N}';
const word = (alternatives: string) =>
  new RegExp(`(?<![${letters}])(?:${alternatives})(?![${letters}])`, 'u');
const optOut = [
  word("(?:do not|don't|dont|never)\\s+(?:ever\\s+)?(?:call|contact|phone|ring|message|text)"),
  /^\s*stop[\s.!]*$/,
  word('unsubscribe|take me off|pareshan\\s+mat'),
  word('stop\\s+(?:calling|contacting|phoning)'),
  word('(?:remove|delete)\\s+(?:me|my number)'),
  word('no more calls'),
  word('(?:call|phone|contact)\\s+(?:mat|nahi|nahin|na)\\s+(?:karo|karna|karein|kijiye|karen)'),
  word('number\\s+(?:hata|delete)'),
  word('(?:कॉल|फोन|फ़ोन|संपर्क)\\s+(?:मत|नहीं|ना|न)\\s+(?:करो|करना|करें|कीजिए)'),
];
const decline = [
  word("not interested|no thanks|no thank you|(?:don't|do not) need"),
  word('(?:nahi|nahin)\\s+chahiye|interested\\s+nahi|zaroorat\\s+nahi'),
  word('नहीं\\s+चाहिए|रुचि\\s+नहीं|ज़रूरत\\s+नहीं|जरूरत\\s+नहीं'),
];
const human = [
  word('(?:talk|speak)\\s+to\\s+(?:a\\s+)?(?:person|human|someone|manager|agent)|real person'),
  word('(?:insaan|insan|kisi)\\s+(?:insaan\\s+|insan\\s+)?se\\s+baat'),
  word('(?:इंसान|व्यक्ति|आदमी)\\s+से\\s+बात'),
];
const yes = [
  word('yes|yeah|yep|sure|ok|okay|go ahead|sounds good|fine|consultation'),
  word('haan|han|ha|theek hai|thik hai|bilkul|zaroor|confirm'),
  word('हाँ|हां|ठीक है|बिल्कुल|जरूर'),
];
const confirmYes = [
  word(
    'yes|yeah|yep|sure|ok|okay|go ahead|confirm|book it|haan|han|ha|theek hai|thik hai|bilkul|zaroor',
  ),
  word('हाँ|हां|ठीक है|बिल्कुल|जरूर'),
];
const negative = [word("no|nope|not|never|don't|do not|nahi|nahin|mat"), word('नहीं|नही|मत')];
// "No problem" is agreement, not refusal.
const negated = (said: string) => test(negative, said.replace(/\bno (?:problem|worries)\b/g, ''));
const question = [
  /\?\s*$/,
  word('what|where|when|how|why|who|which|do you|are you|can you|is there'),
  word('kya|kab|kahan|kaise|kaun|kyun|kitna'),
  word('क्या|कब|कहाँ|कहां|कैसे|कौन|क्यों|कितना'),
];
const test = (patterns: RegExp[], text: string) => patterns.some((p) => p.test(text));

const hourWords: Record<string, number> = {};
[
  ['one', 'ek', 'एक'],
  ['two', 'do', 'दो'],
  ['three', 'teen', 'तीन'],
  ['four', 'chaar|char', 'चार'],
  ['five', 'paanch|panch', 'पांच|पाँच'],
  ['six', 'chhe|che|chhah', 'छह|छः'],
  ['seven', 'saat', 'सात'],
  ['eight', 'aath', 'आठ'],
  ['nine', 'nau', 'नौ'],
  ['ten', 'das', 'दस'],
  ['eleven', 'gyarah', 'ग्यारह'],
  ['twelve', 'barah', 'बारह'],
].forEach((names, index) =>
  names.flatMap((n) => n.split('|')).forEach((n) => (hourWords[n] = index + 1)),
);
const hourWordPattern = new RegExp(
  `(?<![${letters}])(${Object.keys(hourWords).join('|')})\\s*(?:baje|bje|बजे|o'clock|oclock|am|pm)(?![${letters}])`,
  'u',
);
const clock = /(?<![\d:.])(\d{1,2})[:.](\d{2})(?!\d)/;
const digitHour = new RegExp(
  `(?<![\\d:.,])(\\d{1,2})\\s*(?:am|pm|baje|bje|बजे|o'clock|oclock)(?![${letters}])|(?<![${letters}])at\\s+(\\d{1,2})(?![\\d:]|\\.\\d)`,
  'u',
);
const periodMarks: [Slot['period'], RegExp][] = [
  ['am', word('morning|subah|सुबह')],
  ['pm', word('evening|afternoon|shaam|sham|dopahar|शाम|दोपहर')],
];

function parseSlot(text: string): Slot {
  const slot: Slot = {};
  if (word('day after tomorrow|parso|परसों').test(text)) slot.day = 2;
  else if (word('tomorrow|kal|कल').test(text)) slot.day = 1;
  else if (word('today|aaj|आज').test(text)) slot.day = 0;
  const colon = clock.exec(text);
  const digits = digitHour.exec(text);
  const spoken = hourWordPattern.exec(text);
  if (colon && Number(colon[1]) <= 23 && Number(colon[2]) <= 59) {
    slot.hour = Number(colon[1]);
    slot.minute = Number(colon[2]);
  } else if (digits) slot.hour = Number(digits[1] ?? digits[2]);
  else if (spoken) slot.hour = hourWords[spoken[1]!];
  if (slot.hour !== undefined && slot.hour > 23) delete slot.hour;
  if (slot.hour !== undefined && slot.minute === undefined && word('saade|साढ़े|साढे').test(text))
    slot.minute = 30;
  const mark = /(?<![\d:.])\d{1,2}(?:[:.]\d{2})?\s*(am|pm)(?![\p{L}])/u.exec(text);
  const spokenMark = /(?<![\p{L}])(am|pm)(?![\p{L}])/u.exec(text);
  if (mark) slot.period = mark[1] as 'am' | 'pm';
  else if (spoken && spokenMark) slot.period = spokenMark[1] as 'am' | 'pm';
  else for (const [period, pattern] of periodMarks) if (pattern.test(text)) slot.period = period;
  if (slot.period === undefined && word('night|raat|रात').test(text)) slot.night = true;
  return slot;
}
// A new hour replaces the old time, including its minutes.
function merge(a: Slot, b: Slot): Slot {
  const next = { ...a, ...b };
  if (b.hour !== undefined && b.minute === undefined) delete next.minute;
  if (b.period !== undefined) delete next.night;
  return next;
}
const certain = (s: Slot) =>
  s.hour !== undefined &&
  (s.period !== undefined || s.night === true || s.hour > 12 || s.hour === 0);
const complete = (s: Slot) => s.day !== undefined && certain(s);
function hour24(s: Slot) {
  const h = s.hour!;
  if (h > 12 || h === 0) return h;
  if (s.period === undefined && s.night) return h === 12 ? 0 : h <= 5 ? h : h + 12;
  if (s.period === 'pm') return h === 12 ? 12 : h + 12;
  return h === 12 ? 0 : h;
}
// Today's slot must still be ahead of the clock in the business time zone.
function passed(s: Slot, c: Context) {
  if (s.day !== 0) return false;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: c.timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(c.now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return hour24(s) * 60 + (s.minute ?? 0) <= get('hour') * 60 + get('minute');
}
function describe(s: Slot, c: Context) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: c.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(c.now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const date = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + s.day!));
  const shownDate = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).formatToParts(date);
  const field = (type: string) => shownDate.find((p) => p.type === type)!.value;
  const day = `${field('weekday')}, ${field('day')} ${field('month')} ${field('year')}`;
  const h = hour24(s);
  const shown = h % 12 === 0 ? 12 : h % 12;
  const minute = String(s.minute ?? 0).padStart(2, '0');
  return `${day}, ${shown}:${minute} ${h < 12 ? 'AM' : 'PM'} (${c.timeZone})`;
}

const rupees = (paise: string) => '₹' + new Intl.NumberFormat('en-IN').format(Number(paise) / 100);
type Period = (h: number, day?: number) => string;
const text = {
  English: {
    intro: (p: Profile) =>
      `Hello, this is ${p.name}, an AI assistant for ${p.service}. How can I help you today?`,
    offer: (p: Profile) =>
      `Our ${p.service} costs ${rupees(p.pricePaise)}. Would you like to go ahead, or arrange a consultation?`,
    consult:
      'I cannot change that price, but I can arrange a consultation. Which day and time suit you?',
    handoff: 'I will refer you to a person who can help with that.',
    optOut: 'Understood. I will not call you again. I am sorry for the trouble. Goodbye.',
    decline: 'No problem. Thank you for your time. Goodbye.',
    day: 'Which day works for you?',
    time: 'What time suits you?',
    period: ((h: number) => `Do you mean ${h} AM or ${h} PM?`) as Period,
    past: 'That time has already passed. Which time suits you?',
    confirm: (s: string) => `Shall I book ${s}? Say yes to confirm.`,
    booked: (s: string) =>
      `Booked for ${s}. This is a demo, so nothing was added to a calendar. Goodbye.`,
    again: 'Okay. Which day and time suit you instead?',
    clarify: 'I do not have that yet. Could you tell me more?',
    schedule: 'Great. Which day and time suit you?',
  },
  Hinglish: {
    intro: (p: Profile) =>
      `Namaste, main ${p.name} hoon, ${p.service} ke liye AI assistant. Main aapki kaise madad kar sakti hoon?`,
    offer: (p: Profile) =>
      `Hamari ${p.service} ki keemat ${rupees(p.pricePaise)} hai. Kya aap aage badhna chahenge, ya consultation rakhein?`,
    consult:
      'Main yeh keemat badal nahi sakti, lekin consultation rakh sakti hoon. Kaunsa din aur samay theek rahega?',
    handoff: 'Main aapko kisi insaan se jodti hoon jo isme madad karenge.',
    optOut: 'Samajh gayi. Main dobara call nahi karungi. Takleef ke liye maaf kijiye. Namaste.',
    decline: 'Koi baat nahi. Aapke samay ke liye dhanyavaad. Namaste.',
    day: 'Kaunsa din theek rahega?',
    time: 'Kaunsa samay theek rahega?',
    period: (h: number, day?: number) =>
      `${['Aaj', 'Kal', 'Parso'][day ?? -1] ?? ''} ${h} baje — subah ya shaam?`.trim(),
    past: 'Woh samay nikal chuka hai. Kaunsa samay theek rahega?',
    confirm: (s: string) =>
      `Kya main ${s} ke liye book kar doon? Confirm karne ke liye haan boliye.`,
    booked: (s: string) =>
      `${s} ke liye book ho gaya. Yeh demo hai, isliye calendar mein kuch nahi jodha gaya. Namaste.`,
    again: 'Theek hai. Dusra din aur samay batayein.',
    clarify: 'Abhi mere paas yeh jaankari nahi hai. Kya aap thoda aur bata sakte hain?',
    schedule: 'Badhiya. Kaunsa din aur samay theek rahega?',
  },
  Hindi: {
    intro: (p: Profile) =>
      `नमस्ते, मैं ${p.name} हूँ, ${p.service} के लिए एआई असिस्टेंट। मैं आपकी कैसे मदद कर सकती हूँ?`,
    offer: (p: Profile) =>
      `हमारी ${p.service} की कीमत ${rupees(p.pricePaise)} है। क्या आप आगे बढ़ना चाहेंगे, या परामर्श रखें?`,
    consult: 'मैं यह कीमत नहीं बदल सकती, लेकिन परामर्श रख सकती हूँ। कौन सा दिन और समय ठीक रहेगा?',
    handoff: 'मैं आपको किसी व्यक्ति से जोड़ती हूँ जो इसमें मदद करेंगे।',
    optOut: 'समझ गई। मैं दोबारा कॉल नहीं करूँगी। असुविधा के लिए क्षमा करें। नमस्ते।',
    decline: 'कोई बात नहीं। आपके समय के लिए धन्यवाद। नमस्ते।',
    day: 'कौन सा दिन ठीक रहेगा?',
    time: 'कौन सा समय ठीक रहेगा?',
    period: ((h: number) => `${h} बजे — सुबह या शाम?`) as Period,
    past: 'वह समय बीत चुका है। कौन सा समय ठीक रहेगा?',
    confirm: (s: string) => `क्या मैं ${s} के लिए बुक कर दूँ? पुष्टि के लिए हाँ कहें।`,
    booked: (s: string) => `${s} के लिए बुक हो गया। यह डेमो है, इसलिए कैलेंडर में कुछ नहीं जोड़ा गया। नमस्ते।`,
    again: 'ठीक है। कृपया दूसरा दिन और समय बताएँ।',
    clarify: 'अभी मेरे पास यह जानकारी नहीं है। क्या आप थोड़ा और बता सकते हैं?',
    schedule: 'बढ़िया। कौन सा दिन और समय ठीक रहेगा?',
  },
};

function enter(s: Session, stage: Stage, outcome: Outcome = s.outcome): Session {
  return { ...s, stage, outcome, trail: s.stage === stage ? s.trail : [...s.trail, stage] };
}
const fresh: Session = {
  stage: 'introduction',
  outcome: 'in-progress',
  trail: ['introduction'],
  clarified: false,
  slot: {},
  confirming: false,
};
export function begin(p: Profile) {
  return { session: enter(fresh, 'qualification'), reply: text[p.language].intro(p) };
}
function finish(s: Session, stage: Stage, outcome: Outcome, reply: string, events: Event[] = []) {
  return { session: enter(s, stage, outcome), reply, events };
}
// A number is a price only with a clear price cue, never a phone number, count or time.
function priceIn(line: string) {
  const marked =
    /(?<![\p{L}])(?:₹|rs\.?|inr)\s*(\d[\d,]*)|(\d[\d,]*)\s*(?:rupees?|rs\b|inr|रुपये|रुपए)/u.exec(
      line,
    );
  const cued =
    /(?<![\p{L}\p{N}])(?:for|about|price|cost|rate|budget|only|keemat|kimat|कीमत|बजट)\s+(?:rs\.?\s*|₹\s*)?(\d[\d,]{2,6})(?![\d,]|\s*(?:am|pm|baje))/u.exec(
      line,
    );
  const lone =
    /^\s*(\d[\d,]{2,6})(?:\s+(?:is|fine|ok|okay|only|hai|chalega|theek hai))*[\s.!]*$/u.exec(line);
  const raw = marked?.[1] ?? marked?.[2] ?? cued?.[1] ?? lone?.[1];
  const rupee = raw && Number(raw.replaceAll(',', ''));
  return rupee ? rupee * 100 : undefined;
}
export function turn(session: Session, p: Profile, line: string, c: Context): Step {
  if (closed.includes(session.stage)) return { session, events: [] };
  const t = text[p.language];
  const said = line.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'");
  if (test(optOut, said)) return finish(session, 'opt-out', 'opt-out', t.optOut, ['opt-out']);
  if (test(human, said)) return finish(session, 'handoff', 'handoff', t.handoff, ['handoff']);
  if (test(decline, said)) return finish(session, 'end', 'declined', t.decline);
  const asks = test(question, said);
  if (session.stage === 'scheduling') return schedule(session, p, line, said, asks, c);
  if (session.stage === 'offer') {
    const offered = priceIn(said);
    if (offered !== undefined) {
      if (offered < Number(p.minimumPaise))
        return { session: enter(session, 'scheduling'), reply: t.consult, events: [] };
      if (offered < Number(p.pricePaise))
        return finish(session, 'handoff', 'handoff', t.handoff, ['handoff']);
      return { session: enter(session, 'scheduling'), reply: t.schedule, events: [] };
    }
    if (negated(said) && !asks) return finish(session, 'end', 'declined', t.decline);
    if (test(yes, said))
      return { session: enter(session, 'scheduling'), reply: t.schedule, events: [] };
  }
  if (asks || session.stage === 'offer') return { session, lookup: line.trim(), events: [] };
  return { session: enter(session, 'offer'), reply: t.offer(p), events: [] };
}

function schedule(
  s: Session,
  p: Profile,
  line: string,
  said: string,
  asks: boolean,
  c: Context,
): Step {
  const t = text[p.language];
  // The approved floor still applies while a time is being arranged.
  const offered = priceIn(said);
  if (offered !== undefined && offered < Number(p.pricePaise)) {
    if (offered < Number(p.minimumPaise)) return { session: s, reply: t.consult, events: [] };
    return finish(s, 'handoff', 'handoff', t.handoff, ['handoff']);
  }
  const found = parseSlot(said);
  const learned = Object.keys(found).length > 0;
  if (s.confirming && !learned) {
    if (negated(said))
      return { session: { ...s, slot: {}, confirming: false }, reply: t.again, events: [] };
    if (asks) return { session: s, lookup: line.trim(), events: [] };
    if (test(confirmYes, said))
      return finish(s, 'end', 'booked', t.booked(describe(s.slot, c)), ['booked']);
    return { session: s, reply: t.confirm(describe(s.slot, c)), events: [] };
  }
  const slot = merge(s.slot, found);
  if (!learned) {
    if (asks) return { session: s, lookup: line.trim(), events: [] };
    if (negated(said)) return finish(s, 'end', 'declined', t.decline);
    return { session: s, reply: s.slot.day === undefined ? t.day : t.time, events: [] };
  }
  const next = { ...s, slot, confirming: false };
  if (complete(slot) && passed(slot, c))
    return {
      session: { ...next, slot: { day: slot.day }, confirming: false },
      reply: t.past,
      events: [],
    };
  if (complete(slot))
    return {
      session: { ...next, confirming: true },
      reply: t.confirm(describe(slot, c)),
      events: [],
    };
  if (slot.hour !== undefined && !certain(slot))
    return { session: next, reply: t.period(slot.hour, slot.day), events: [] };
  return { session: next, reply: slot.day === undefined ? t.day : t.time, events: [] };
}

export function answered(session: Session, p: Profile, found: string | undefined): Step {
  if (closed.includes(session.stage)) return { session, events: [] };
  if (found) return { session, reply: found, events: [] };
  const t = text[p.language];
  if (p.escalation === 'clarify' && !session.clarified)
    return { session: { ...session, clarified: true }, reply: t.clarify, events: [] };
  return finish(session, 'handoff', 'handoff', t.handoff, ['handoff']);
}
