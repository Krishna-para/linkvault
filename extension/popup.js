const $ = (id) => document.getElementById(id);
const store = {
  get: () => chrome.storage.local.get(['server', 'accessToken', 'refreshToken']),
  set: (data) => chrome.storage.local.set(data),
  clear: () => chrome.storage.local.remove(['accessToken', 'refreshToken']),
};

async function api(path, options = {}, retry = true) {
  const { server, accessToken, refreshToken } = await store.get();
  const res = await fetch(`${server}/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}`, ...options.headers },
  });
  if (res.status === 401 && retry && refreshToken) {
    const r = await fetch(`${server}/api/auth/refresh`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }),
    });
    if (r.ok) {
      const t = await r.json();
      await store.set({ accessToken: t.accessToken, refreshToken: t.refreshToken });
      return api(path, options, false);
    }
    await store.clear();
    show('login');
    throw new Error('Session expired, please log in again');
  }
  const data = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  return data;
}

function show(view) {
  $('login-view').classList.toggle('hidden', view !== 'login');
  $('save-view').classList.toggle('hidden', view !== 'save');
  $('logout').classList.toggle('hidden', view !== 'save');
}

async function initSaveView() {
  show('save');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  $('page-title').textContent = tab.title;
  $('page-url').textContent = tab.url;
  $('save-btn').dataset.url = tab.url;
  try {
    const folders = await api('/folders');
    $('folder').innerHTML = '<option value="">No folder</option>' +
      folders.map((f) => `<option value="${f.id}">${f.name.replace(/</g, '&lt;')}</option>`).join('');
  } catch (e) { $('save-msg').textContent = e.message; }
}

$('login-btn').addEventListener('click', async () => {
  const server = $('server').value.replace(/\/$/, '');
  $('login-msg').textContent = '';
  try {
    const res = await fetch(`${server}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: $('email').value, password: $('password').value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    await store.set({ server, accessToken: data.accessToken, refreshToken: data.refreshToken });
    initSaveView();
  } catch (e) {
    $('login-msg').textContent = e.message || 'Could not reach the server';
  }
});

$('save-btn').addEventListener('click', async () => {
  const btn = $('save-btn');
  const msg = $('save-msg');
  btn.disabled = true;
  btn.textContent = 'Saving…';
  try {
    const link = await api('/links', {
      method: 'POST',
      body: JSON.stringify({
        url: btn.dataset.url,
        folderId: $('folder').value ? Number($('folder').value) : null,
        tags: $('tags').value.split(',').map((t) => t.trim()).filter(Boolean),
        notes: $('notes').value || undefined,
      }),
    });
    msg.className = 'msg ok';
    msg.textContent = `✓ Saved "${link.title}"`;
    setTimeout(() => window.close(), 1200);
  } catch (e) {
    msg.className = 'msg err';
    msg.textContent = e.message;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Save page';
  }
});

$('logout').addEventListener('click', async () => {
  const { server, refreshToken } = await store.get();
  if (refreshToken) {
    fetch(`${server}/api/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
  }
  await store.clear();
  show('login');
});

store.get().then(({ server, accessToken }) => {
  if (server) $('server').value = server;
  if (accessToken) initSaveView();
  else show('login');
});
