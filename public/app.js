const list = document.querySelector('#list');
const notice = document.querySelector('#notice');
const dialog = document.querySelector('#editor');
const form = document.querySelector('#contact-form');
let contacts = [];
let currentMode = 'demo';
const esc = value => String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function initials(c) { return `${c.firstName?.[0] || ''}${c.lastName?.[0] || ''}`.toUpperCase() || '•'; }
function fullName(c) { return `${c.firstName || ''} ${c.lastName || ''}`.trim() || 'Unnamed contact'; }
function say(message, ok = false) { notice.textContent = message; notice.className = `notice${ok ? ' success' : ''}`; }
async function request(url, options = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
function render() {
  const term = document.querySelector('#search').value.trim().toLowerCase();
  const filtered = contacts.filter(c => `${fullName(c)} ${c.email} ${c.company}`.toLowerCase().includes(term));
  document.querySelector('#count').textContent = `${filtered.length} ${filtered.length === 1 ? 'contact' : 'contacts'}`;
  if (!filtered.length) { list.innerHTML = `<div class="empty">${term ? 'No contacts match your search.' : 'No contacts yet. Add your first contact to get started.'}</div>`; return; }
  list.innerHTML = filtered.map(c => `<article class="contact"><div class="person"><div class="avatar">${esc(initials(c))}</div><div class="name-wrap"><div class="name">${esc(fullName(c))}</div><div class="small">${esc(c.phone || 'No phone number')}</div></div></div><div class="contact-email">${esc(c.email || 'No email')}</div><div class="company">${esc(c.company || '—')}</div><div class="row-actions"><button data-edit="${esc(c.id)}">Edit</button><button class="delete" data-delete="${esc(c.id)}">Delete</button></div></article>`).join('');
}
async function refresh() { say(''); try { const [data, status] = await Promise.all([request('/api/contacts'), request('/api/status')]); contacts = data.contacts || []; currentMode = status.mode; document.querySelector('#mode').textContent = currentMode === 'demo' ? 'Demo data' : 'Connected to Wix'; render(); } catch (e) { say(e.message); } }
function openForm(contact) {
  form.reset(); document.querySelector('#form-error').textContent = ''; document.querySelector('#contact-id').value = contact?.id || ''; document.querySelector('#revision').value = contact?.revision || ''; document.querySelector('#form-title').textContent = contact ? 'Edit contact' : 'Add contact';
  document.querySelector('#first').value = contact?.firstName || ''; document.querySelector('#last').value = contact?.lastName || ''; document.querySelector('#email').value = contact?.email || ''; document.querySelector('#phone').value = contact?.phone || ''; document.querySelector('#company').value = contact?.company || ''; dialog.showModal();
}
document.querySelector('#add').addEventListener('click', () => openForm());
document.querySelector('#cancel').addEventListener('click', () => dialog.close());
document.querySelector('#close').addEventListener('click', () => dialog.close());
document.querySelector('#refresh').addEventListener('click', refresh);
document.querySelector('#search').addEventListener('input', render);
list.addEventListener('click', async event => {
  const editId = event.target.dataset.edit; const deleteId = event.target.dataset.delete;
  if (editId) openForm(contacts.find(c => c.id === editId));
  if (deleteId) {
    const c = contacts.find(x => x.id === deleteId);
    if (!confirm(`Delete ${fullName(c)}? This cannot be undone.`)) return;
    try { await request(`/api/contacts/${encodeURIComponent(deleteId)}`, { method: 'DELETE' }); say('Contact deleted.', true); await refresh(); } catch (e) { say(e.message); }
  }
});
form.addEventListener('submit', async event => {
  event.preventDefault(); const id = document.querySelector('#contact-id').value;
  const payload = { firstName: document.querySelector('#first').value, lastName: document.querySelector('#last').value, email: document.querySelector('#email').value, phone: document.querySelector('#phone').value, company: document.querySelector('#company').value };
  const button = document.querySelector('#save'); button.disabled = true; button.textContent = 'Saving…';
  try { await request(id ? `/api/contacts/${encodeURIComponent(id)}` : '/api/contacts', { method: id ? 'PATCH' : 'POST', headers: id ? { 'x-contact-revision': document.querySelector('#revision').value } : {}, body: JSON.stringify(payload) }); dialog.close(); say(id ? 'Contact updated.' : 'Contact added.', true); await refresh(); }
  catch (e) { document.querySelector('#form-error').textContent = e.message; }
  finally { button.disabled = false; button.textContent = 'Save contact'; }
});
refresh();
