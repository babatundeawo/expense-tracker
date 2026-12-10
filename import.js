CATS.Expense.splice(-1, 0, 'Transfer', 'Bank charges');
const RULES = [['Bank charges', /charge|\bfee\b|\bvat\b|stamp duty|levy|commission|sms alert/i], ['Food', /food|restaurant|eatery|kitchen|supermarket|grocer/i], ['Travel', /uber|bolt|fuel|petrol|filling|transport|flight|airline/i], ['Rent', /\brent\b/i], ['Bills', /airtime|\bdata\b|mtn|glo\b|airtel|dstv|gotv|electric|ikedc|ibedc|water/i], ['Entertainment', /netflix|spotify|cinema|showmax|bet9ja|sporty/i], ['Shopping', /\bpos\b|jumia|konga|store|mall|market/i], ['Transfer', /transfer|trf|nip/i]];
const MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function toDate(v) {
  if (v instanceof Date) return new Date(v.getTime() + 432e5).toISOString().slice(0, 10);
  const s = String(v).trim();
  let y, m, d, x;
  if ((x = s.match(/^(\d{4})-(\d\d?)-(\d\d?)/))) [, y, m, d] = x;
  else if ((x = s.match(/^(\d\d?)[-/. ]([A-Za-z]{3,9}|\d\d?)[-/. ,]+(\d{4}|\d\d)\b/))) { [, d, m, y] = x; if (isNaN(m)) m = MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1; }
  else return null;
  if (y < 100) y = 2000 + Number(y);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function toAmount(v) {
  if (typeof v === 'number') return v;
  const x = String(v).replace(/[₦$£€,\s]|NGN/g, '').match(/^([-+(])?(\d+(\.\d+)?)\)?(CR|DR)?$/i);
  return x ? Number(x[2]) * (x[1] === '-' || x[1] === '(' || /dr/i.test(x[4]) ? -1 : 1) : null;
}
// rows: arrays of {v: value, x: horizontal position}
function parseRows(rows) {
  const heads = { debit: /debit|withdraw|money out|paid out/i, credit: /credit|deposit|money in|paid in|lodg/i, amount: /^amount/i, balance: /balance/i };
  let cols = null;
  const out = [], seen = {};
  for (const row of rows) {
    const found = {};
    for (const c of row) for (const k in heads) if (typeof c.v === 'string' && c.v.length < 30 && heads[k].test(c.v.trim())) found[k] ??= c.x;
    if (row.some(c => /date/i.test(c.v)) && (found.debit ?? found.credit ?? found.amount) !== undefined) { cols = found; continue; }
    if (!cols) continue;
    const dateCell = row.find(c => toDate(c.v));
    if (!dateCell) continue;
    const got = {}, words = [];
    let mark = '';
    for (const c of row) {
      if (toDate(c.v)) continue;
      const n = toAmount(c.v);
      if (n === null) { if (/^(dr|debit|cr|credit)$/i.test(c.v)) mark = c.v; else words.push(String(c.v).trim()); continue; }
      const near = Object.keys(cols).sort((a, b) => Math.abs(cols[a] - c.x) - Math.abs(cols[b] - c.x))[0];
      if (Math.abs(cols[near] - c.x) < 60) got[near] = n;
    }
    let value = got.credit ? Math.abs(got.credit) : got.debit ? -Math.abs(got.debit) : got.amount;
    if (!value) continue;
    if (/^d/i.test(mark)) value = -Math.abs(value);
    const title = words.filter(Boolean).join(' ').slice(0, 60) || 'Bank transaction';
    const type = value > 0 ? 'Income' : 'Expense', cents = Math.round(Math.abs(value) * 100), date = toDate(dateCell.v);
    const key = [date, type, cents, title].join('|');
    seen[key] = (seen[key] || 0) + 1;
    const category = type === 'Income' ? (/salary|payroll/i.test(title) ? 'Salary' : 'Other') : (RULES.find(r => r[1].test(title))?.[0] ?? 'Other');
    out.push({ id: `${key}|${seen[key]}`, title, cents, type, category, date });
  }
  return out;
}
async function readPdf(data) {
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  task.onPassword = give => { const p = prompt('This PDF is locked. Enter its password:'); if (p === null) task.destroy(); else give(p); };
  const pdf = await task.promise, rows = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const { items: bits } = await (await pdf.getPage(n)).getTextContent();
    const lines = [];
    for (const b of bits.filter(b => b.str.trim())) {
      const y = b.transform[5];
      let line = lines.find(l => Math.abs(l.y - y) < 3);
      if (!line) lines.push(line = { y, cells: [] });
      line.cells.push({ v: b.str.trim(), x: b.transform[4] + b.width / 2 });
    }
    rows.push(...lines.sort((a, b) => b.y - a.y).map(l => l.cells.sort((a, b) => a.x - b.x)));
  }
  return rows;
}
async function readSheet(data, csv) {
  const XLSX = await import('./vendor/xlsx.mjs');
  const book = XLSX.read(data, { cellDates: true, raw: csv });
  return book.SheetNames.flatMap(name => XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, defval: '' }))
    .map(r => r.map((v, i) => ({ v, x: i * 100 })).filter(c => c.v !== ''));
}
let pending = [];
$('file').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  pending = []; $('add').hidden = true; $('found').textContent = 'Reading the statement…';
  try {
    const data = new Uint8Array(await file.arrayBuffer()), name = file.name.toLowerCase();
    pending = parseRows(name.endsWith('.pdf') ? await readPdf(data) : await readSheet(data, name.endsWith('.csv')));
    const have = new Set(items.map(t => t.id)), fresh = pending.filter(t => !have.has(t.id));
    $('found').textContent = pending.length
      ? `Found ${pending.length} transactions (${fresh.length} new): money in ${money(total(pending, 'Income'))}, money out ${money(total(pending, 'Expense'))}. Compare these totals with your statement before adding.`
      : 'No transactions found. The file needs a table with Date and Debit, Credit or Amount headings. Scanned pictures cannot be read.';
    pending = fresh; $('add').hidden = !fresh.length;
  } catch { $('found').textContent = 'Could not open that file. Check the password and file type, then try again.'; }
  e.target.value = '';
};
$('add').onclick = () => {
  items.push(...pending); save();
  $('month').value = pending.map(t => t.date.slice(0, 7)).sort().at(-1);
  $('add').hidden = true; $('found').textContent = 'Added. The report shows the latest month; change the month to see others.';
  render(); report(); $('report').scrollIntoView();
};
function report() {
  const month = $('month').value, list = items.filter(t => t.date.startsWith(month)), spent = list.filter(t => t.type === 'Expense');
  const inc = total(list, 'Income'), exp = total(spent, 'Expense');
  const top = CATS.Expense.map(c => [c, total(spent.filter(t => t.category === c), 'Expense')]).sort((a, b) => b[1] - a[1])[0];
  const big = [...spent].sort((a, b) => b.cents - a.cents)[0];
  const lines = list.length ? [`Report for ${month}: ${list.length} transactions.`, `Income ${money(inc)}, expenses ${money(exp)}, savings ${money(inc - exp)}.`, inc ? `You spent ${Math.round(exp / inc * 100)}% of your income.` : 'No income recorded this month.', big ? `Biggest category: ${top[0]} (${money(top[1])}).` : '', big ? `Largest expense: ${big.title}, ${money(big.cents)} on ${big.date}.` : '', `Bank charges: ${money(total(spent.filter(t => t.category === 'Bank charges'), 'Expense'))}.`] : ['No transactions for this month yet.'];
  $('summary').replaceChildren(...lines.filter(Boolean).map(l => el('p', l)));
}
new MutationObserver(report).observe($('list'), { childList: true });
$('print').onclick = () => window.print();
render();
