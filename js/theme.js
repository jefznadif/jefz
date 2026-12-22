// Warna accent bergeser pelan ke hue acak berikutnya.
(() => {
  const root = document.documentElement;
  let h = Math.random() * 360, from = h, to = h, start = 0;
  const DURATION = 12000;
  function tick() {
    const now = Date.now();
    if (now - start >= DURATION) {
      from = to;
      to = from + (60 + Math.random() * 120) * (Math.random() < .5 ? -1 : 1);
      start = now;
    }
    const t = (now - start) / DURATION;
    h = from + (to - from) * (t * t * (3 - 2 * t));
    root.style.setProperty('--h', (((h % 360) + 360) % 360).toFixed(1));
  }
  tick();
  setInterval(() => { if (!document.hidden) tick(); }, 120);

  // Modal tumbuh dari arah tombol yang ditekan.
  document.addEventListener('click', e => {
    const { clientX: x, clientY: y } = e;
    requestAnimationFrame(() => {
      document.querySelectorAll('.modal-overlay.show .modal-box').forEach(box => {
        const r = box.getBoundingClientRect();
        box.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
      });
    });
  }, true);
})();
