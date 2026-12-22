// Mengganti emoji di tombol/menu (bukan isi chat) dengan ikon garis yang seragam.
(() => {
  const x = '<path d="M6 6l12 12M18 6L6 18"/>';
  const cam = '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10l5-3v10l-5-3"/>';
  const spk = '<path d="M4 9h4l5-4v14l-5-4H4z"/>';
  const I = {
    '📹': cam, '📵': cam + '<path d="M3 3l18 18"/>',
    '🔊': spk + '<path d="M16 9a4 4 0 010 6M19 6a8 8 0 010 12"/>', '🔇': spk + '<path d="M16 9l6 6M22 9l-6 6"/>',
    '⏏': '<circle cx="9" cy="8" r="4"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 8l6 6M22 8l-6 6"/>',
    '😊': '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
    '✕': x, '✏': '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    '↩': '<path d="M9 7l-5 5 5 5M4 12h10a6 6 0 016 6"/>',
    '⋮': '<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3"/>',
    '🗑': '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    '⚠': '<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>',
    '👋': '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
    '⛶': '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    '+': '<path d="M12 5v14M5 12h14"/>', '→': '<path d="M5 12h14M13 6l6 6-6 6"/>', '›': '<path d="M9 6l6 6-6 6"/>',
    '👑': '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
    '👤': '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>',
    '♡': '<path d="M12 20s-8-5-8-11a4.500 4.500 0 018-2.800A4.500 4.500 0 0120 9c0 6-8 11-8 11z"/>',
    '🖼': '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M21 15l-5-5L5 20M8.500 9h.01"/>',
    '🎬': cam, '🎙': '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
    '‹': '<path d="M15 6l-6 6 6 6"/>'
  };
  const svg = p => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const SEL = '.monitor-btn,.emoji-trigger,.bubble-action-btn,.msg-action-item,.note-option-item,.modal-close,' +
    '.reply-banner-close,.sel-cancel-btn,.g-del,.confirm-icon,.fab-btn,.read-author-option,#monitorFloating button,' +
    '.lightbox-close,.lightbox-prev,.lightbox-next,.pin-submit,.acc-arrow,.logout-btn,' +
    '.topbar-user,.msg-sender,.countdown-label,.reply-prev-text,#replyBannerText';

  function paint(el) {
    if (el.classList.contains('logout-btn') && !el.querySelector('svg')) {
      el.setAttribute('aria-label', 'Logout'); el.title = 'Logout'; el.innerHTML = svg(I['👋']); return;
    }
    if (el.matches('.topbar-user,.msg-sender,.countdown-label')) {
      for (const n of [...el.childNodes]) {
        if (n.nodeType !== 3) continue;
        const t = n.data.trimEnd(), key = ['👑', '👤', '♡'].find(k => t.endsWith(k));
        if (!key) continue;
        n.data = t.slice(0, -key.length);
        const box = document.createElement('template');
        box.innerHTML = svg(I[key]);
        n.after(box.content);
      }
      return;
    }
    for (const n of el.childNodes) {
      if (n.nodeType !== 3) continue;
      const t = n.data.replace(/\uFE0F/g, '').trim();
      const key = Object.keys(I).find(k => t.startsWith(k));
      if (!key) continue;
      const box = document.createElement('template');
      box.innerHTML = svg(I[key]);
      n.data = t.slice(key.length).trim();
      el.insertBefore(box.content, n);
      return;
    }
  }
  function scan(node) {
    const el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || el.nodeType !== 1) return;
    const host = el.closest(SEL);
    if (host) paint(host);
    el.querySelectorAll(SEL).forEach(paint);
  }
  scan(document.body);
  new MutationObserver(list => list.forEach(m => {
    scan(m.target.matches?.(SEL) || m.type === 'characterData' ? m.target : m.addedNodes[0] || m.target.parentElement || document.body);
    m.addedNodes.forEach(n => n.nodeType === 1 && scan(n));
  })).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
