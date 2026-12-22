// Buttons with data-copy-email copy the address instead of opening a mail app.
{
  const addr = 'albert.tang100@gmail.com';
  const status = document.getElementById('copy-status');
  for (const b of document.querySelectorAll('[data-copy-email]')) {
    b.addEventListener('click', async () => {
      let ok = true;
      try { await navigator.clipboard.writeText(addr); } catch { ok = false; }
      const msg = ok ? 'Email copied' : addr;
      b.dataset.done = msg;
      if (status) status.textContent = ok ? 'Email address copied' : 'Email address: ' + addr;
      clearTimeout(b._t);
      b._t = setTimeout(() => { delete b.dataset.done; }, ok ? 2000 : 6000);
    });
  }
}
