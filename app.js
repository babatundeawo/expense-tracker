const $ = id => document.getElementById(id), form = $('form'), f = form.elements;
const CATS = { Income: ['Salary','Freelancing','Investments','Other'], Expense: ['Food','Shopping','Travel','Rent','Bills','Entertainment','Other'] };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let items = read('tx', []), editing = null, limit = 10;
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const money = c => new Intl.NumberFormat('en-NG', { style: 'currency', currency: $('cur').value }).format(c / 100);
const total = (list, type) => list.filter(t => t.type === type).reduce((s, t) => s + t.cents, 0);
const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: cls ?? '' });
const bar = (value, max, label, cls) => { const p = el('progress', '', cls); p.max = max || 1; p.value = value; p.ariaLabel = label; p.title = label; return p; };
const save = () => { try { localStorage.setItem('tx', JSON.stringify(items)); } catch { $('msg').textContent = 'Could not save. Check that browser storage is allowed.'; } };
const fillCats = () => f.category.replaceChildren(...CATS[f.type.value].map(c => el('option', c)));
function reset() { editing = null; form.reset(); fillCats(); f.date.value = today(); $('formTitle').textContent = 'Add transaction'; }
const shown = () => items.filter(t => t.date.startsWith($('month').value)
  && (!$('ft').value || t.type === $('ft').value)
  && t.cents >= Number($('min').value) * 100
  && (t.title + ' ' + t.category).toLowerCase().includes($('q').value.toLowerCase()))
  .sort((a, b) => b.date.localeCompare(a.date));
function render() {
  const month = items.filter(t => t.date.startsWith($('month').value));
  const inc = total(month, 'Income'), exp = total(month, 'Expense');
  $('inc').textContent = money(inc); $('exp').textContent = money(exp); $('bal').textContent = money(inc - exp);
  $('all').textContent = 'All-time balance: ' + money(total(items, 'Income') - total(items, 'Expense'));
  const pct = inc ? Math.round(exp / inc * 100) : 0;
  $('used').value = Math.min(pct, 100);
  $('pct').textContent = inc ? `${pct}% of income spent` : 'Add income to see how much of it you spend.';
  const cats = CATS.Expense.map(c => [c, total(month.filter(t => t.category === c), 'Expense')]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  $('cats').replaceChildren(...(cats.length ? cats.map(([c, v]) => { const d = el('div', `${c}: ${money(v)} (${Math.round(v / exp * 100)}%)`, 'row'); d.append(bar(v, exp, c)); return d; }) : [el('p', 'No expenses this month yet.')]));
  const [y, m] = $('month').value.split('-').map(Number);
  const months = [5,4,3,2,1,0].map(n => new Date(Date.UTC(y, m - 1 - n)).toISOString().slice(0, 7));
  const data = months.map(k => { const l = items.filter(t => t.date.startsWith(k)); return [k, total(l, 'Income'), total(l, 'Expense')]; });
  const max = Math.max(...data.flatMap(d => d.slice(1)));
  $('trend').replaceChildren(...data.map(([k, i, e]) => { const d = el('div', k); d.append(bar(i, max, 'Income ' + money(i), 'a'), bar(e, max, 'Expenses ' + money(e), 'b')); return d; }));
  const list = shown();
  $('list').replaceChildren(...list.slice(0, limit).map(t => {
    const li = el('li'), edit = el('button', 'Edit'), del = el('button', 'Delete'), acts = el('span');
    edit.onclick = () => { editing = t.id; f.type.value = t.type; fillCats(); f.title.value = t.title; f.amount.value = t.cents / 100; f.category.value = t.category; f.date.value = t.date; $('formTitle').textContent = 'Edit transaction'; form.scrollIntoView(); };
    del.onclick = () => { if (confirm(`Delete "${t.title}"?`)) { items = items.filter(x => x.id !== t.id); if (editing === t.id) reset(); save(); render(); } };
    acts.append(edit, ' ', del);
    li.append(el('span', `${t.date}  ${t.title} (${t.category})`), el('b', `${t.type === 'Income' ? '+' : '−'}${money(t.cents)}`, t.type), acts);
    return li;
  }));
  if (!list.length) $('list').append(el('li', 'No matching transactions. Add one above.'));
  $('more').hidden = list.length <= limit;
}
form.onsubmit = e => {
  e.preventDefault();
  const title = f.title.value.trim(), cents = Math.round(Number(f.amount.value) * 100);
  if (!title || !(cents > 0)) { $('msg').textContent = 'Enter a title and an amount above zero.'; return; }
  const t = { id: editing ?? crypto.randomUUID(), title, cents, type: f.type.value, category: f.category.value, date: f.date.value };
  items = [...items.filter(x => x.id !== t.id), t];
  $('month').value = t.date.slice(0, 7); save(); reset(); render(); $('msg').textContent = 'Saved.';
};
form.querySelector('[type=reset]').onclick = e => { e.preventDefault(); reset(); };
f.type.onchange = fillCats;
['month','q','ft','min'].forEach(id => $(id).oninput = () => { limit = 10; render(); });
$('cur').value = read('cur', 'NGN');
$('cur').onchange = () => { try { localStorage.setItem('cur', JSON.stringify($('cur').value)); } catch {} render(); };
$('more').onclick = () => { limit += 10; render(); };
$('csv').onclick = () => {
  const q = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = [['Date','Title','Category','Type','Amount'], ...shown().map(t => [t.date, t.title, t.category, t.type, t.cents / 100])];
  const a = el('a'); a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = `expenses-${$('month').value}.csv`; a.click(); URL.revokeObjectURL(a.href);
};
$('month').value = today().slice(0, 7); reset(); render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
