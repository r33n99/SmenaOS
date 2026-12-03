// Isolated UX prototype: it never calls the application or Supabase.
const goods = [
  { id: 0, name: 'Капучино', price: 220, category: 'Кофе', frequent: true },
  { id: 1, name: 'Латте', price: 250, category: 'Кофе', frequent: true },
  { id: 2, name: 'Эспрессо', price: 160, category: 'Кофе', frequent: false },
  { id: 3, name: 'Круассан', price: 180, category: 'Еда', frequent: true },
  { id: 4, name: 'Сэндвич', price: 340, category: 'Еда', frequent: false },
  { id: 5, name: 'Вода', price: 80, category: 'Напитки', frequent: true },
];
const descriptions = {
  photo: 'Рекомендуемый: 2 колонки на телефоне, чек рядом на широком планшете.',
  dense: '3 колонки на телефоне: больше товаров, меньше фото и короче подписи.',
  popular: 'Частые товары открываются первыми. Полный каталог доступен в «Все».',
};
const byId = (id) => document.getElementById(id);
const cash = (amount) => `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(amount)} сом`;
function readSaved(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
const savedDraft = readSaved('smenaos-ux-draft', {});
let quantities = savedDraft.quantities ?? savedDraft;
let receipts = readSaved('smenaos-ux-receipts', []);
let variant = 'photo';
let category = 'Все';
let method = savedDraft.method ?? 'Наличные';
let screen = 'sale';
let toastTimer;
byId('notes').value = savedDraft.notes ?? '';

function selected() { return goods.filter((p) => quantities[p.id] > 0); }
function total() { return selected().reduce((n, p) => n + p.price * quantities[p.id], 0); }
function count() { return selected().reduce((n, p) => n + quantities[p.id], 0); }
function rememberFocus() { return document.activeElement?.dataset.focusKey; }
function restoreFocus(key) { if (key) [...document.querySelectorAll('[data-focus-key]')].find((element) => element.dataset.focusKey === key && !element.disabled)?.focus({ preventScroll: true }); }
function notify(text) {
  clearTimeout(toastTimer);
  byId('toast').textContent = text;
  byId('toast').hidden = false;
  toastTimer = setTimeout(() => { byId('toast').hidden = true; }, 3000);
}
function persistDraft() {
  try { localStorage.setItem('smenaos-ux-draft', JSON.stringify({ quantities, method, notes: byId('notes').value })); }
  catch { notify('Черновик не удалось сохранить в браузере'); }
}
function setQuantity(id, delta) {
  quantities[id] = Math.min(99, Math.max(0, (quantities[id] || 0) + delta));
  persistDraft();
  render();
}
function stepper(p, scope = 'catalog') {
  const row = document.createElement('div'); row.className = 'quantity';
  for (const delta of [-1, 0, 1]) {
    if (!delta) { const out = document.createElement('output'); out.textContent = quantities[p.id] || 0; out.setAttribute('aria-label', `Количество ${p.name}`); row.append(out); continue; }
    const button = document.createElement('button'); button.textContent = delta === -1 ? '−' : '+';
    button.dataset.focusKey = `quantity-${scope}-${p.id}-${delta}`;
    button.setAttribute('aria-label', `${delta === -1 ? 'Убрать' : 'Добавить ещё'} ${p.name}`);
    button.disabled = delta === -1 ? !quantities[p.id] : quantities[p.id] === 99;
    button.addEventListener('click', () => setQuantity(p.id, delta)); row.append(button);
  }
  return row;
}
function renderCatalog() {
  const focusKey = rememberFocus();
  const query = byId('search').value.trim().toLocaleLowerCase('ru');
  const visible = goods.filter((p) => p.name.toLocaleLowerCase('ru').includes(query) && (category === 'Все' || (category === 'Частые' ? p.frequent : category === p.category)));
  byId('products').replaceChildren(...visible.map((p) => {
    const tile = document.createElement('article'); tile.className = 'product'; tile.dataset.selected = String(quantities[p.id] > 0);
    const button = document.createElement('button'); button.className = 'product__add'; button.setAttribute('aria-label', `Добавить ${p.name}`);
    button.dataset.focusKey = `add-${p.id}`;
    button.innerHTML = `<span class="product__photo" style="background-position:${[0,50,100][p.id % 3]}% ${p.id > 2 ? 100 : 0}%"></span><span class="product__info"><strong>${p.name}</strong><span>${cash(p.price)}</span></span>`;
    button.addEventListener('click', () => setQuantity(p.id, 1)); tile.append(button, stepper(p)); return tile;
  }));
  byId('no-results').hidden = visible.length > 0;
  byId('clear-search').hidden = !query;
  const categories = variant === 'popular' ? ['Частые', 'Все', 'Кофе', 'Еда', 'Напитки'] : ['Все', 'Кофе', 'Еда', 'Напитки'];
  byId('categories').replaceChildren(...categories.map((c) => {
    const button = document.createElement('button'); button.textContent = c; button.setAttribute('aria-pressed', String(c === category));
    button.dataset.focusKey = `category-${c}`;
    button.addEventListener('click', () => { category = c; renderCatalog(); }); return button;
  }));
  restoreFocus(focusKey);
}
function renderTicket(target) {
  target.replaceChildren();
  if (!selected().length) { const empty = document.createElement('p'); empty.className = 'empty'; empty.textContent = 'Чек пуст'; target.append(empty); return; }
  selected().forEach((p) => {
    const item = document.createElement('div'); item.className = 'ticket-item';
    item.innerHTML = `<div class="ticket-item__info"><span>${p.name}</span><strong>${cash(p.price * quantities[p.id])}</strong></div>`;
    item.append(stepper(p, target.id)); target.append(item);
  });
}
function renderPayments() {
  const focusKey = rememberFocus();
  document.querySelectorAll('.payment').forEach((container, index) => {
    container.replaceChildren(...['Наличные', 'Карта', 'Перевод'].map((m) => {
      const button = document.createElement('button'); button.textContent = m; button.setAttribute('aria-pressed', String(method === m));
      button.dataset.focusKey = `payment-${index}-${m}`;
      button.addEventListener('click', () => { method = m; persistDraft(); renderPayments(); }); return button;
    }));
  });
  restoreFocus(focusKey);
}
function renderHistory() {
  const n = receipts.length;
  const word = n % 100 >= 11 && n % 100 <= 14 ? 'чеков' : n % 10 === 1 ? 'чек' : n % 10 >= 2 && n % 10 <= 4 ? 'чека' : 'чеков';
  byId('receipt-count').textContent = `${n} ${word}`;
  byId('history-list').replaceChildren(...receipts.map((r) => {
    const row = document.createElement('article'); row.className = 'receipt';
    const details = document.createElement('div'); const label = document.createElement('p');
    label.textContent = r.items.map((p) => `${p.quantity} × ${p.name}`).join(', ');
    const date = document.createElement('span'); date.textContent = `${r.time} · ${r.method}`; details.append(label, date);
    const amount = document.createElement('strong'); amount.textContent = cash(r.total); row.append(details, amount); return row;
  }));
  if (!receipts.length) { byId('history-list').innerHTML = '<p class="empty">Продаж пока нет</p>'; }
  byId('shift-revenue').textContent = cash(receipts.reduce((s, r) => s + r.total, 0));
  byId('shift-cash').textContent = cash(5000 + receipts.filter((r) => r.method === 'Наличные').reduce((s, r) => s + r.total, 0));
}
function render() {
  const focusKey = rememberFocus();
  renderCatalog(); renderTicket(byId('desktop-items')); renderTicket(byId('mobile-items')); renderPayments(); renderHistory();
  document.querySelectorAll('.total-value').forEach((el) => { el.textContent = cash(total()); });
  document.querySelectorAll('.cart-count').forEach((el) => { el.textContent = `Чек · ${count()} шт.`; });
  document.querySelectorAll('.save-sale, #open-ticket').forEach((button) => { button.disabled = !count(); });
  document.querySelectorAll('.clear-cart').forEach((button) => { button.disabled = !count(); });
  restoreFocus(focusKey);
}
function setScreen(value) {
  screen = value;
  for (const s of ['sale', 'history', 'shift']) byId(`${s}-screen`).hidden = s !== screen;
  byId('cart-dock').hidden = screen !== 'sale';
  document.querySelectorAll('.work-tabs button').forEach((button) => { if (button.dataset.screen === screen) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current'); });
}
document.querySelectorAll('[data-screen]').forEach((button) => button.addEventListener('click', () => setScreen(button.dataset.screen)));
document.querySelectorAll('[data-variant]').forEach((button) => {
  if (button.tagName !== 'BUTTON') return;
  button.addEventListener('click', () => {
    variant = button.dataset.variant; category = variant === 'popular' ? 'Частые' : 'Все';
    document.querySelector('.pos').dataset.variant = variant; byId('variant-note').textContent = descriptions[variant];
    document.querySelectorAll('.variants button').forEach((b) => b.setAttribute('aria-pressed', String(b === button))); renderCatalog();
  });
});
byId('search').addEventListener('input', renderCatalog);
byId('clear-search').addEventListener('click', () => { byId('search').value = ''; renderCatalog(); byId('search').focus(); });
byId('open-ticket').addEventListener('click', () => byId('checkout').showModal());
byId('close-ticket').addEventListener('click', () => byId('checkout').close());
byId('notes').addEventListener('input', persistDraft);
document.querySelectorAll('.clear-cart').forEach((button) => button.addEventListener('click', () => { quantities = {}; byId('notes').value = ''; persistDraft(); render(); }));
document.querySelectorAll('.save-sale').forEach((button) => button.addEventListener('click', () => {
  if (!count()) return;
  const receipt = { time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }), method, total: total(), items: selected().map((p) => ({ name: p.name, quantity: quantities[p.id] })) };
  try { localStorage.setItem('smenaos-ux-receipts', JSON.stringify([receipt, ...receipts])); localStorage.setItem('smenaos-ux-draft', JSON.stringify({ quantities: {}, method, notes: '' })); } catch { notify('Не удалось сохранить прототип продажи'); return; }
  receipts.unshift(receipt); quantities = {}; byId('notes').value = ''; byId('checkout').close(); render(); notify(`Записано · ${cash(receipt.total)}`);
}));
function shiftDialog(kind) {
  byId('shift-dialog-title').textContent = kind === 'expense' ? 'Расход' : 'Закрытие смены';
  byId('shift-dialog-context').textContent = kind === 'expense' ? 'Наличные · Центр' : `Ожидается ${byId('shift-cash').textContent}. Пересчитайте кассу.`;
  byId('cash-input').value = ''; byId('shift-dialog').showModal();
}
byId('show-expense').addEventListener('click', () => shiftDialog('expense'));
byId('show-close').addEventListener('click', () => shiftDialog('close'));
byId('close-shift-dialog').addEventListener('click', () => byId('shift-dialog').close());
byId('shift-demo-action').addEventListener('click', () => { byId('shift-dialog').close(); notify('Экран прототипа просмотрен'); });
render();
