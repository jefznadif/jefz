// ===== NOTIFIKASI BROWSER / WEB PUSH =====
let pushActive = false;

const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);

async function callPush(body) {
  const { data, error } = await sb.functions.invoke('push-admin', { body });
  if (error) throw error;
  return data;
}

// Dipanggil dari sisi USER. Throttle supaya admin tidak dibanjiri.
function pushAdmin(action, id) {
  if (!currentAccount || currentAccount.role === 'admin') return;
  const gap = { online: 60000, typing: 30000 }[action];
  if (gap) {
    const k = 'push_' + action;
    if (Date.now() - Number(localStorage.getItem(k) || 0) < gap) return;
    localStorage.setItem(k, Date.now());
  }
  callPush({ action, id }).catch((e) => console.warn('push gagal', e));
}

async function showLocalNotif(title, body) {
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, { body, tag: 'jefz-local', renotify: true, icon: 'icons/icon-192.png' });
  } catch (e) { console.warn(e); }
}

function urlKey(s) {
  const raw = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function enablePush() {
  if (!pushSupported()) return toast('Browser tidak mendukung. iPhone: Add to Home Screen dulu', false);
  if (await Notification.requestPermission() !== 'granted') return toast('Izin ditolak. Aktifkan di pengaturan situs browser', false);
  const key = localStorage.getItem('adminPushKey') || (document.getElementById('pushKey') || {}).value;
  if (!key) return toast('Masukkan kunci admin', false);
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription()
      || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlKey(VAPID_PUBLIC_KEY) });
    await callPush({ action: 'subscribe', key: key.trim(), sub: sub.toJSON() });
    localStorage.setItem('adminPushKey', key.trim());
    pushActive = true;
    document.getElementById('pushBar')?.remove();
    toast('Notifikasi aktif ✓');
  } catch (e) {
    localStorage.removeItem('adminPushKey');
    toast('Gagal aktifkan. Cek kunci dan setup Supabase', false);
    console.error(e);
  }
}

function showPushBar() {
  if (document.getElementById('pushBar')) return;
  const bar = document.createElement('div');
  bar.id = 'pushBar';
  bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:500;display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:16px;background:var(--bubble-their);border:1px solid var(--bubble-bt);color:var(--text);backdrop-filter:blur(16px);font-size:13px;';
  bar.innerHTML = (localStorage.getItem('adminPushKey') ? '<span style="flex:1">Notifikasi HP belum aktif</span>'
    : '<input id="pushKey" type="password" placeholder="Kunci admin" style="flex:1;min-width:0;padding:8px;border-radius:10px;border:1px solid var(--separator);background:transparent;color:inherit">')
    + '<button type="button" id="pushOn" style="padding:8px 12px;border:0;border-radius:10px;background:var(--accent);color:#fff">Aktifkan</button>'
    + '<button type="button" id="pushLater" style="border:0;background:none;color:inherit">✕</button>';
  document.body.appendChild(bar);
  document.getElementById('pushOn').onclick = enablePush;
  document.getElementById('pushLater').onclick = () => bar.remove();
}

// Dipanggil saat dashboard terbuka
async function initAdminPush() {
  if (!currentAccount || currentAccount.role !== 'admin') return;
  if (pushSupported() && Notification.permission === 'granted' && localStorage.getItem('adminPushKey')) await enablePush();
  if (!pushActive) showPushBar();
}

async function disablePush() {
  if (!currentAccount || currentAccount.role !== 'admin' || !pushSupported()) return;
  try {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (sub) { await callPush({ action: 'unsubscribe', endpoint: sub.endpoint }); await sub.unsubscribe(); }
  } catch (e) { console.warn(e); }
}
