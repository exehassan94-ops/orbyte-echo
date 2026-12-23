export type AssistantProfile = {
  name: string;
  service: string;
  language: 'English' | 'Hindi' | 'Hinglish';
  pricePaise: string;
  minimumPaise: string;
  escalation: 'clarify' | 'handoff';
  documents: { title: string; text: string }[];
  faqs: { question: string; answer: string }[];
};
export type AssistantVersion = {
  assistantId: string;
  revision: number;
  version: string;
  publishedAt: string;
  profile: AssistantProfile;
};
function record(v: unknown, size: number): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === size;
}
function text(v: unknown, length: number, multi = false) {
  return (
    typeof v === 'string' &&
    !!v.trim() &&
    [...v].length <= length &&
    !/[\p{Cc}\p{Cs}]/u.test(multi ? v.replace(/[\r\n]/g, '') : v)
  );
}
function entries(
  rows: unknown,
  max: number,
  key: string,
  value: string,
  keyLength: number,
  length: number,
) {
  const seen = new Set<string>();
  return (
    Array.isArray(rows) &&
    rows.length <= max &&
    rows.every((row) => {
      if (!record(row, 2) || !text(row[key], keyLength) || !text(row[value], length, true))
        return false;
      const title = String(row[key]).trim().normalize().toLowerCase();
      if (seen.has(title)) return false;
      seen.add(title);
      return true;
    })
  );
}
const price = (v: unknown) => typeof v === 'string' && /^[1-9]\d{0,8}$/.test(v);
export function validProfile(p: unknown): p is AssistantProfile {
  return (
    record(p, 8) &&
    text(p.name, 80) &&
    text(p.service, 120) &&
    ['English', 'Hindi', 'Hinglish'].some((l) => p.language === l) &&
    (p.escalation === 'handoff' || p.escalation === 'clarify') &&
    price(p.minimumPaise) &&
    price(p.pricePaise) &&
    Number(p.minimumPaise) <= Number(p.pricePaise) &&
    entries(p.documents, 3, 'title', 'text', 100, 4000) &&
    entries(p.faqs, 8, 'question', 'answer', 160, 500)
  );
}
