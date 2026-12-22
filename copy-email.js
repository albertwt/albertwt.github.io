// Buttons with data-copy-email copy the address instead of opening a mail app.
{
  // Kept in pieces so the full address never appears in the page code, where spam bots look for it.
  const addr = ['albert.tang100', 'gmail.com'].join(String.fromCharCode(64));
  for (const t of document.querySelectorAll('[data-email-text]')) t.textContent = addr;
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
