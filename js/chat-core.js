// ================================================================
// CHAT-CORE.JS
// State, helpers, status, presence, realtime sync
// ================================================================

// ===== STATE =====
let chatChannel     = null;
let presenceChannel = null;
let isChatActive    = false;
let chatLoaded      = false;
let seenMsgIds      = new Set();
let otherUser       = null;
let presenceTimer   = null;
let typingTimer     = null;
let selfTyping      = false;
let pollTimer       = null;
let lastPollTs      = null;
const statusMap     = {};

// ===== NOTIFIKASI ADMIN (pesan baru / online / mengetik dari user) =====
let notifPermAsked  = false;
let prevOtherOnline = null;
let prevOtherTyping = false;

function requestAdminNotifPerm() {
  if (notifPermAsked) return;
  notifPermAsked = true;
  if (!currentAccount || currentAccount.role !== 'admin') return;
  if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;
  Notification.requestPermission().catch(() => {});
}

function beepNotif() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.08;
    o.connect(g); g.connect(ctx.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    o.stop(ctx.currentTime + 0.22);
    setTimeout(() => ctx.close(), 300);
  } catch (e) {}
}

// Hanya dipakai di sisi admin, untuk aktivitas dari akun user (bukan admin sendiri).
function notifyAdmin(title, body) {
  if (!currentAccount || currentAccount.role !== 'admin') return;
  if (document.visibilityState === 'visible') { toast(title + (body ? ' — ' + body : '')); beepNotif(); }
  // Saat di latar belakang: push dari server yang menampilkan. Lokal hanya cadangan.
  else if (!pushActive && 'Notification' in window && Notification.permission === 'granted') showLocalNotif(title, body);
}

// ===== HELPERS =====
function esc(s) {
  return s ? String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;') : '';
}
function fmtTime(d) {
  return new Date(d).toLocaleTimeString('id-ID', { hour:'2-digit', minute:'2-digit' });
}
function fmtDateTime(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('id-ID', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit' });
}
function fmtDuration(s) {
  s = Math.max(0, Math.round(s));
  const m = Math.floor(s / 60), sc = s % 60;
  return m + ':' + (sc < 10 ? '0' : '') + sc;
}
function fmtBytes(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b/1024).toFixed(1) + ' KB';
  return (b/1048576).toFixed(2) + ' MB';
}
function scrollToBottom(el, smooth) {
  if (!el) return;
  requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'instant' }));
}
function showErr(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg; t.className = 'toast show err';
  setTimeout(() => { t.className = 'toast'; }, 5000);
}
async function rpc(fn, params) { try { await sb.rpc(fn, params); } catch (e) {} }

function autoResize(el) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}

// ===== FIX HEADER KEYBOARD =====
function fixHeaderOnKeyboard() {
  if (!window.visualViewport) return;
  const topbar = document.querySelector('.topbar');
  const nav    = document.querySelector('.bottom-nav');
  const tab    = document.getElementById('tabChat');
  function onVP() {
    const vh = window.visualViewport.height, ot = window.visualViewport.offsetTop;
    if (topbar) topbar.style.top = ot + 'px';
    if (tab && tab.classList.contains('active-tab')) {
      tab.style.top    = (ot + 62) + 'px';
      tab.style.bottom = (window.innerHeight - ot - vh + 68) + 'px';
    }
    if (nav) nav.style.bottom = (window.innerHeight - ot - vh) + 'px';
  }
  window.visualViewport.addEventListener('resize', onVP);
  window.visualViewport.addEventListener('scroll', onVP);
}

// ===== TYPING =====  (logika kirim/terima ada di presence.js)
function setTypingUI(show, name) {
  let el = document.getElementById('typingBubble');
  if (!show) { if (el) el.style.display = 'none'; return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'typingBubble'; el.style.cssText = 'display:flex;padding:2px 14px 8px;';
    el.innerHTML = '<div style="background:var(--bubble-their);border:1px solid var(--bubble-bt);border-radius:18px;border-bottom-left-radius:5px;padding:8px 14px;display:flex;align-items:center;gap:8px;"><span id="typingName" style="font-size:11px;color:var(--text3);font-weight:500;"></span><span class="typing-dots"><span></span><span></span><span></span></span></div>';
    const list = document.getElementById('chatList');
    if (list && list.parentNode) list.parentNode.insertBefore(el, list.nextSibling);
  }
  const n = document.getElementById('typingName'); if (n) n.textContent = (name || '') + ' mengetik';
  el.style.display = 'flex';
  scrollToBottom(document.getElementById('chatList'), true);
}

// ===== STATUS =====
function statusHtml(s) {
  if (s === 'sent')      return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" width="14" height="14" class="status-sent"><polyline points="3 8 6 11 13 4.5"/></svg>';
  if (s === 'delivered') return '<svg viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="2.2" width="16" height="14" class="status-delivered"><polyline points="2 8 5 11 10.5 5"/><polyline points="7.5 8 10.5 11 16 5"/></svg>';
  if (s === 'read')      return '<svg viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="2.2" width="16" height="14" class="status-read"><polyline points="2 8 5 11 10.5 5"/><polyline points="7.5 8 10.5 11 16 5"/></svg>';
  return '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" width="13" height="13" class="status-pending"><circle cx="8" cy="8" r="6.5"/><polyline points="8 4.5 8 8 10.5 10"/></svg>';
}

const STATUS_RANK = { pending: 0, sent: 1, delivered: 2, read: 3 };

// Status hanya boleh naik: 1 centang -> 2 centang -> dibaca
function setStatusInDom(msgId, status) {
  const id = String(msgId);
  if ((STATUS_RANK[status] || 0) > (STATUS_RANK[statusMap[id]] || 0)) statusMap[id] = status;
  const ic = document.querySelector('[data-status-msg-id="' + id + '"]');
  if (ic && ic.dataset.s !== statusMap[id]) { ic.dataset.s = statusMap[id]; ic.innerHTML = statusHtml(statusMap[id]); }
}

// Sisi PENGIRIM: hanya baris milik penerima yang dihitung
async function preloadAllStatuses(msgIds) {
  if (!msgIds.length || !currentAccount) return;
  try {
    const { data } = await sb.from('message_status').select('message_id,status')
      .in('message_id', msgIds).neq('recipient_name', currentAccount.name);
    if (data) data.forEach(r => setStatusInDom(r.message_id, r.status));
  } catch (e) {}
}

// Sisi PENERIMA: tandai diterima / dibaca, sekali saja supaya jamnya tidak berubah
let receiptBusy = false, receiptAgain = false;
async function syncReceipts() {
  if (!currentAccount || !otherUser) return;
  if (receiptBusy) { receiptAgain = true; return; }
  receiptBusy = true;
  try {
    const tab = document.getElementById('tabChat');
    const reading = document.visibilityState === 'visible' && !!tab && tab.classList.contains('active-tab');
    const want = reading ? 'read' : 'delivered';
    const { data: msgs, error } = await sb.from('chat_messages').select('id')
      .eq('sender_name', otherUser).order('created_at', { ascending: false }).limit(100);
    if (error || !msgs || !msgs.length) return;
    const { data: rows, error: e2 } = await sb.from('message_status').select('message_id,status,delivered_at')
      .eq('recipient_name', currentAccount.name).in('message_id', msgs.map(m => m.id));
    if (e2) return;
    const mine = new Map(rows.map(r => [String(r.message_id), r]));
    await Promise.all(msgs.map(m => {
      const old = mine.get(String(m.id));
      if (old && STATUS_RANK[old.status] >= STATUS_RANK[want]) return null;
      const now = new Date().toISOString();
      const row = { message_id: m.id, recipient_name: currentAccount.name, status: want, updated_at: now, user_agent: navigator.userAgent };
      if (!old || !old.delivered_at) row.delivered_at = now;
      if (want === 'read') row.read_at = now;
      return sb.from('message_status').upsert(row, { onConflict: 'message_id,recipient_name' });
    }));
  } catch (e) { console.warn('receipt', e); }
  finally {
    receiptBusy = false;
    if (receiptAgain) { receiptAgain = false; syncReceipts(); }
  }
}
const markRead = () => syncReceipts();

// Cadangan bila event realtime terlewat: cek pesan sendiri yang belum dibaca
function refreshReceipts() {
  if (!currentAccount || document.visibilityState !== 'visible') return;
  const ids = [...document.querySelectorAll('[data-status-msg-id]')].map(e => e.dataset.statusMsgId)
    .filter(id => !id.startsWith('temp_') && statusMap[id] !== 'read').slice(-50);
  preloadAllStatuses(ids);
}

// ===== TOPBAR USER =====
function _updateTopbarUser() {
  if (!currentAccount) return;
  const their = currentAccount.name === "Jef'z" ? 'Ndifaa' : "Jef'z";
  const el = document.getElementById('topbarUser');
  if (el) el.textContent = their;
}

// ===== REALTIME =====
function startRealtime() {
  if (chatChannel) { try { sb.removeChannel(chatChannel); } catch (e) {} chatChannel = null; }
  chatChannel = sb.channel('chat_' + Date.now())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (p) => {
      if (!p.new) return;
      const id = String(p.new.id); if (seenMsgIds.has(id)) return;
      appendMsg(p.new, true);
      if (currentAccount && p.new.sender_name !== currentAccount.name) {
        syncReceipts();
        if (currentAccount.role === 'admin') {
          const preview = String(p.new.message || '').startsWith('[img]') ? '📷 Foto'
            : String(p.new.message || '').startsWith('[video]') ? '🎬 Video'
            : String(p.new.message || '').startsWith('[voice]') ? '🎙 Voice note'
            : (p.new.message || '');
          notifyAdmin('Pesan baru dari ' + p.new.sender_name, preview);
        }
      }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages' }, (p) => { if (p.new) updateMsgInDom(p.new); })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, (p) => {
      if (!p.old || !p.old.id) return;
      const el = document.querySelector('[data-msg-id="' + p.old.id + '"]'); if (el) el.remove();
      seenMsgIds.delete(String(p.old.id));
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'message_status' }, (p) => {
      if (!p.new || !currentAccount || p.new.recipient_name === currentAccount.name) return; setStatusInDom(p.new.message_id, p.new.status);
    })
    .subscribe();
}

function startPoll() {
  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    if (!isChatActive || !lastPollTs) return;
    try {
      const { data } = await sb.from('chat_messages').select('*').gt('created_at', lastPollTs).order('created_at', { ascending: true });
      if (data && data.length) { data.forEach(m => appendMsg(m, true)); lastPollTs = data[data.length-1].created_at; }
    } catch (e) {}
  }, 3000);
}

// Presence (online / mengetik / terakhir dilihat) dipindah ke presence.js

// ===== PULIHKAN KONEKSI SAAT TAB DIKEMBALIKAN DARI BFCACHE =====
window.addEventListener('pageshow', (e) => {
  if (!e.persisted || !currentAccount) return;
  if (typeof startPresence === 'function') startPresence();
  if (typeof startRealtime === 'function') startRealtime();
  if (typeof startPoll === 'function') startPoll();
});
