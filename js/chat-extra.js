// Pemisah tanggal dan lompat ke pesan yang dibalas.
(() => {
  const list = document.getElementById('chatList');
  if (!list) return;

  function label(d) {
    const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const now = new Date(), diff = Math.round((day(now) - day(d)) / 864e5);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    const opt = { day: 'numeric', month: 'long' };
    if (d.getFullYear() !== now.getFullYear()) opt.year = 'numeric';
    return d.toLocaleDateString('en-GB', opt);
  }

  const watch = () => mo.observe(list, { childList: true });
  function separators() {
    mo.disconnect();
    const anchor = [...list.querySelectorAll('.msg-row')].find(r => r.getBoundingClientRect().bottom > list.getBoundingClientRect().top);
    const before = anchor && anchor.getBoundingClientRect().top;
    list.querySelectorAll('.date-sep').forEach(e => e.remove());
    let last = '';
    list.querySelectorAll('.msg-row').forEach(row => {
      const d = new Date(row.dataset.ts);
      if (isNaN(d) || d.toDateString() === last) return;
      last = d.toDateString();
      const sep = document.createElement('div');
      sep.className = 'date-sep';
      sep.textContent = label(d);
      row.before(sep);
    });
    if (anchor) list.scrollTop += anchor.getBoundingClientRect().top - before; // jangan loncat
    watch();
  }
  const mo = new MutationObserver(separators);
  separators();
  let today = new Date().toDateString();
  setInterval(() => {
    if (new Date().toDateString() !== today) { today = new Date().toDateString(); separators(); }
  }, 60000);

  const find = id => [...list.querySelectorAll('.msg-row')].find(r => r.dataset.msgId === id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let busy = false;

  async function jump(id) {
    let row = find(id);
    for (let i = 0; !row && i < 40 && !chatAllHistoryLoaded; i++) {
      if (chatLoadingMore) await wait(250);
      else await loadOlderMessages(list);
      row = find(id);
    }
    if (!row) { toast('Pesan asli tidak ditemukan', false); return; }
    row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // tunggu scroll berhenti, baru pantulkan
    for (let i = 0, prev = null; i < 30 && prev !== list.scrollTop; i++) { prev = list.scrollTop; await wait(90); }
    row.querySelector('.msg-block').animate(
      [{ translate: '0 0', scale: 1 }, { translate: '0 -12px', scale: 1.06 }, { translate: '0 3px', scale: .98 },
       { translate: '0 -5px', scale: 1.02 }, { translate: '0 0', scale: 1 }],
      { duration: 700, easing: 'ease-out' });
    row.querySelector('.bubble').animate(
      [0, 1, 0, 1, 0].map(on => ({ filter: on ? 'brightness(1.9)' : 'brightness(1)', outline: `2px solid ${on ? '#fff' : 'transparent'}` })),
      { duration: 1100 });
  }

  list.addEventListener('click', async e => {
    const quote = e.target.closest('.reply-preview');
    if (!quote || selectionActive) return;
    e.stopPropagation();
    if (busy) return;
    if (!quote.dataset.replyId) { toast('Pesan asli tidak ditemukan', false); return; }
    busy = true;
    try { await jump(quote.dataset.replyId); } finally { busy = false; }
  }, true);
})();
