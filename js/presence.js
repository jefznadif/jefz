// ================================================================
// PRESENCE.JS — online / mengetik / terakhir dilihat
// Status live dikirim lewat Realtime Broadcast (tanpa lewat database).
// Database hanya dipakai untuk menyimpan "terakhir dilihat".
// ================================================================
const PING_MS          = 4000;   // kabar "masih di sini"
const ONLINE_TTL_MS    = 10000;  // tanpa kabar selama ini = offline
const TYPING_IDLE_MS   = 2500;   // berhenti ngetik selama ini = selesai
const TYPING_RESEND_MS = 2000;
const TYPING_TTL_MS    = 4500;
const DB_BEAT_MS       = 15000;

let presenceJoined = false, presenceTimers = [], typingSentAt = 0;
let peer = { seenAt: 0, online: false, typingUntil: 0, lastSeen: 0 };
let peerExpiry = null, settledAt = 0, shownTyping = false;

const isVisible = () => document.visibilityState === 'visible';

function sendState(extra) {
  if (!presenceChannel || !presenceJoined || !currentAccount) return;
  presenceChannel.send({ type: 'broadcast', event: 'state', payload: {
    from: currentAccount.name, online: isVisible(), typing: selfTyping && isVisible(), ...extra
  } });
}

function saveLastSeen(online) {
  if (currentAccount) return rpc('update_presence', { p_username: currentAccount.name, p_is_online: online });
}

function onPeerState(p) {
  if (!p || p.from !== otherUser) return;
  const now = Date.now();
  if (p.online) { peer.online = true; peer.seenAt = now; peer.lastSeen = now; }
  else { if (peer.online) peer.lastSeen = now; peer.online = false; }
  peer.typingUntil = p.online && p.typing ? now + TYPING_TTL_MS : 0;
  if (p.hello) sendState();   // lawan baru masuk: langsung jawab
  renderPresence();
}

async function startPresence() {
  if (!currentAccount) return;
  otherUser = currentAccount.name === "Jef'z" ? 'Ndifaa' : "Jef'z";
  if (presenceChannel) { sendState({ hello: true }); fetchPresence(); return; }

  presenceChannel = sb.channel('jefz_presence')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, () => syncReceipts())
    .on('broadcast', { event: 'state' }, ({ payload }) => onPeerState(payload))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_presence' }, (p) => {
      if (p.new && p.new.username === otherUser) applyLastSeen(p.new);
    })
    .subscribe((status) => {
      presenceJoined = status === 'SUBSCRIBED';
      if (presenceJoined) { settledAt = Date.now() + 1500; sendState({ hello: true }); setTimeout(renderPresence, 1600); }
      renderPresence();
    });

  requestAdminNotifPerm();
  if (isVisible()) { saveLastSeen(true); pushAdmin('online'); }
  presenceTimers.forEach(clearInterval);
  presenceTimers = [
    setInterval(() => { if (isVisible()) sendState(); }, PING_MS),
    setInterval(() => { if (isVisible()) saveLastSeen(true); }, DB_BEAT_MS),
    setInterval(syncReceipts, 5000),
    setInterval(refreshReceipts, 3000),
    setInterval(renderPresence, 1000)
  ];
  syncReceipts();
  await fetchPresence();
}

async function stopPresence() {
  stopTyping();
  sendState({ online: false, typing: false });
  await saveLastSeen(false);
  presenceTimers.forEach(clearInterval); presenceTimers = [];
  if (presenceChannel) { try { sb.removeChannel(presenceChannel); } catch (e) {} }
  presenceChannel = null; presenceJoined = false;
}

function applyLastSeen(row) {
  const t = row.last_seen ? new Date(row.last_seen).getTime() : 0;
  if (t > peer.lastSeen) peer.lastSeen = t;
  renderPresence();
}

async function fetchPresence() {
  if (!otherUser) return;
  try {
    const { data } = await sb.from('user_presence').select('last_seen').eq('username', otherUser).maybeSingle();
    if (data) applyLastSeen(data);
  } catch (e) {}
}

function lastSeenLabel(ms) {
  if (!ms) return 'Offline';
  const diff = Math.max(0, Date.now() - ms), mn = Math.floor(diff / 60000);
  const hr = Math.floor(mn / 60), dy = Math.floor(hr / 24);
  const lbl = mn < 1 ? 'baru saja' : mn < 60 ? mn + ' mnt lalu' : hr < 24 ? hr + ' jam lalu'
    : dy < 7 ? dy + ' hari lalu' : new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  return 'Terakhir dilihat ' + lbl;
}

function renderPresence() {
  const el = document.getElementById('topbarOnline'); if (!el || !otherUser) return;
  const userEl = document.getElementById('topbarUser');
  if (userEl && userEl.textContent !== otherUser) userEl.textContent = otherUser;

  const now = Date.now();
  const connected = presenceJoined && navigator.onLine !== false;
  const online = connected && peer.online && now - peer.seenAt < ONLINE_TTL_MS;
  const typing = online && now < peer.typingUntil;

  let cls = 'offline', text;
  if (typing)          { cls = 'typing'; text = otherUser + ' mengetik…'; }
  else if (online)     { cls = 'online'; text = 'Online'; }
  else if (!connected) { text = 'Menghubungkan…'; }
  else                 { text = lastSeenLabel(peer.lastSeen); }

  const key = cls + '|' + text;
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.className = 'topbar-online show ' + cls;
    el.innerHTML = '<span class="topbar-online-dot"></span>' + esc(text);
  }

  // Notif admin hanya saat status benar-benar berubah
  if (connected && now >= settledAt) {
    if (online && prevOtherOnline === false) notifyAdmin(otherUser + ' baru online');
    prevOtherOnline = online;
  }
  if (typing && !prevOtherTyping) notifyAdmin(otherUser + ' sedang mengetik…');
  prevOtherTyping = typing;

  if (typing !== shownTyping) { shownTyping = typing; setTypingUI(typing, otherUser); }
}

// ===== TYPING (sisi pengirim) =====
function onChatInput() {
  if (!currentAccount) return;
  const inp = document.getElementById('chatInput');
  autoResize(inp);
  updateSendMicBtn();
  if (typeof editingMsgId !== 'undefined' && editingMsgId) return;
  if (!inp.value.trim()) { stopTyping(); return; }
  const now = Date.now();
  if (!selfTyping || now - typingSentAt >= TYPING_RESEND_MS) {
    selfTyping = true; typingSentAt = now; sendState(); pushAdmin('typing');
  }
  clearTimeout(typingTimer);
  typingTimer = setTimeout(stopTyping, TYPING_IDLE_MS);
}

function stopTyping() {
  clearTimeout(typingTimer);
  if (!selfTyping) return;
  selfTyping = false;
  sendState();
}

// ===== SIKLUS HIDUP HALAMAN =====
document.addEventListener('visibilitychange', () => {
  if (!currentAccount || !presenceChannel) return;
  if (isVisible()) { sendState({ hello: true }); saveLastSeen(true); pushAdmin('online'); fetchPresence(); syncReceipts(); }
  else { stopTyping(); sendState({ online: false, typing: false }); saveLastSeen(false); }
});
window.addEventListener('pagehide', () => {
  if (!currentAccount) return;
  stopTyping(); sendState({ online: false, typing: false }); saveLastSeen(false);
});
document.addEventListener('focusout', (e) => { if (e.target && e.target.id === 'chatInput') stopTyping(); });
window.addEventListener('offline', () => renderPresence());
window.addEventListener('online', () => { sendState({ hello: true }); renderPresence(); });
