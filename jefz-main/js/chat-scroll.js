// Tombol turun + hitungan pesan baru. Tidak memaksa scroll kalau sedang membaca di atas.
(() => {
  const list = document.getElementById('chatList');
  if (!list) return;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'to-bottom'; btn.setAttribute('aria-label', 'Ke pesan terbaru');
  btn.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg><b hidden></b>';
  const bar = document.querySelector('.chat-bar');
  (bar || document.body).appendChild(btn); // menempel di atas kolom teks
  const badge = btn.querySelector('b');

  let atBottom = true, unread = 0;
  const seen = new Set();
  const original = window.scrollToBottom;

  function render() {
    badge.hidden = !unread;
    badge.textContent = unread > 99 ? '99+' : unread;
    btn.classList.toggle('show', !atBottom);
    const banner = document.getElementById('replyBanner'); // jangan menutupi banner balasan
    btn.style.marginBottom = (banner ? banner.offsetHeight : 0) + 8 + 'px';
  }
  function check() {
    atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 120;
    if (atBottom) unread = 0;
    render();
  }
  // Semua permintaan auto-scroll (pesan masuk, indikator mengetik) lewat sini.
  window.scrollToBottom = (el, smooth) => { if (el !== list || atBottom) original(el, smooth); };

  list.querySelectorAll('.msg-row').forEach(r => seen.add(r.dataset.msgId));
  new MutationObserver(changes => {
    for (const c of changes) for (const n of c.addedNodes) {
      if (!n.classList?.contains('msg-row')) continue;
      const fresh = !seen.has(n.dataset.msgId);
      seen.add(n.dataset.msgId);
      // hanya pesan yang baru ditambahkan di paling bawah (bukan riwayat lama)
      if (!fresh || c.nextSibling || !c.previousSibling) continue;
      if (n.classList.contains('mine')) { atBottom = true; original(list, true); } // kita sendiri yang kirim
      else if (!atBottom) unread++;
    }
    render();
  }).observe(list, { childList: true });

  list.addEventListener('scroll', check, { passive: true });
  addEventListener('resize', render); // keyboard muncul/tutup: posisi tombol saja
  // Bereaksi saat disentuh (bukan menunggu click), sekalian menghentikan scroll yang masih meluncur.
  function go() {
    atBottom = true; unread = 0; render();
    list.style.overflowY = 'hidden';
    list.scrollTop = list.scrollHeight;
    requestAnimationFrame(() => { list.style.overflowY = ''; list.scrollTop = list.scrollHeight; });
  }
  btn.addEventListener('pointerdown', e => { e.preventDefault(); go(); }); // keyboard tetap terbuka
  btn.addEventListener('click', e => { e.preventDefault(); if (!e.detail) go(); });
  const banner = document.getElementById('replyBanner');
  if (banner) new MutationObserver(render).observe(banner, { attributes: true });
})();
