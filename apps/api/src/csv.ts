// One physical line per contact. Reject broken quotes without swallowing later rows.
function fields(line: string) {
  const cells: string[] = [];
  const token = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
  while (cells.length < 5) {
    const match = token.exec(line);
    if (!match) return [];
    cells.push(
      (match[1]?.replaceAll('""', '"') ?? match[2]!).normalize('NFKC').trim().replace(/\s+/gu, ' '),
    );
    if (!match[3]) break;
  }
  return cells;
}
function normalize(line: string, row: number) {
  const cells = fields(line);
  const [name = '', address = '', number = '', company = ''] = cells;
  const email = address.toLowerCase();
  const digits = number.replace(/[ ()-]/g, '');
  const phone = /^[6-9]\d{9}$/.test(digits)
    ? '+91' + digits
    : /^91[6-9]\d{9}$/.test(digits)
      ? '+' + digits
      : digits;
  const error =
    cells.length !== 4 || /[\p{Cc}\p{Cs}]/u.test(line)
      ? 'Expected four CSV fields'
      : !name || name.length > 120 || company.length > 120
        ? 'Check name or company'
        : !email && !phone
          ? 'Email or phone required'
          : email &&
              (email.length > 254 ||
                email.includes('..') ||
                /^[.]|[.]@|[@.]-|-(?:[.]|$)/.test(email) ||
                !/^[a-z0-9_+.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email))
            ? 'Invalid email'
            : number && !/^\+[1-9]\d{7,14}$/.test(phone)
              ? 'Invalid phone'
              : '';
  return { row, name, email, phone, company, error, status: error ? 'invalid' : 'ready' };
}
export function parseCsv(csv: string) {
  const [header = '', ...lines] = csv.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  if (
    fields(header).join(',').toLowerCase() !== 'name,email,phone,company' ||
    fields(header).length !== 4
  )
    return null;
  const rows = lines.flatMap((line, i) => (line.trim() ? [normalize(line, i + 2)] : []));
  return rows.length > 0 && rows.length <= 100 ? rows : null;
}
