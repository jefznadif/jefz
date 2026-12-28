// Opsi tombol Enter: kirim pesan atau baris baru (disimpan per perangkat).
(() => {
  const btn = document.getElementById('enterModeBtn');
  const inp = document.getElementById('chatInput');
  if (!btn || !inp) return;

  const KEY = 'enterMode';
  const ICON = {
    send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
    newline: '<path d="M19 5v6a3 3 0 01-3 3H6M10 10l-4 4 4 4"/>'
  };
  let mode = 'newline'; // default = perilaku lama
  try { if (localStorage.getItem(KEY) === 'send') mode = 'send'; } catch (e) {}
  let shift = false;

  function render() {
    const label = mode === 'send' ? 'Enter = Kirim' : 'Enter = Baris baru';
    btn.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[mode]}</svg>`;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    inp.enterKeyHint = mode === 'send' ? 'send' : 'enter'; // label tombol keyboard HP
  }

  btn.addEventListener('click', () => {
    mode = mode === 'send' ? 'newline' : 'send';
    try { localStorage.setItem(KEY, mode); } catch (e) {}
    render();
    toast(btn.title);
  });

  inp.addEventListener('keydown', (e) => {
    shift = e.shiftKey;
    if (mode !== 'send' || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    sendMsg();
  });

  // Cadangan untuk keyboard Android yang tidak mengirim key "Enter"
  inp.addEventListener('beforeinput', (e) => {
    if (mode !== 'send' || shift || e.inputType !== 'insertLineBreak') return;
    e.preventDefault();
    sendMsg();
  });

  render();
})();
