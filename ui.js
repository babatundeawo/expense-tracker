const sheet = $('sheet'), tabs = document.querySelectorAll('[data-go]'), root = document.documentElement;
function go(view) {
  document.body.dataset.view = view;
  tabs.forEach(b => b.dataset.go === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  scrollTo(0, 0);
}
tabs.forEach(b => b.onclick = () => go(b.dataset.go));
go('overview');
$('new').onclick = () => { reset(); sheet.showModal(); };
$('cancel').onclick = () => sheet.close();
sheet.onclose = () => reset();
$('list').addEventListener('click', e => { if (e.target.textContent === 'Edit') sheet.showModal(); });
form.addEventListener('submit', () => { if ($('msg').textContent === 'Saved.') sheet.close(); });
$('add').addEventListener('click', () => go('overview'));
let timer;
new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => $('msg').textContent = '', 4000); }).observe($('msg'), { childList: true });
try { root.dataset.theme = localStorage.getItem('theme') || ''; } catch {}
$('theme').onclick = () => {
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch {}
};
const drop = document.querySelector('.drop');
drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); $('file').files = e.dataTransfer.files; $('file').dispatchEvent(new Event('change')); };
