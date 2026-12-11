document.addEventListener('DOMContentLoaded', () => {
  const outreach = document.querySelector('[data-ei-outreach]');
  if (!outreach) return;
  const panel = outreach.querySelector('#outreach-panel');
  let pending;
  let opener;

  function syncPanel() {
    const selected = new URL(location.href).searchParams.get('id');
    outreach.querySelectorAll('[data-outreach-contact]').forEach((link) => {
      if (link.dataset.outreachContact === selected) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    panel.hidden = !panel.firstElementChild;
    const copy = panel.querySelector('[data-copy-draft]');
    if (copy && navigator.clipboard) copy.hidden = false;
  }

  function close(url, push) {
    pending?.abort();
    if (push) history.pushState(null, '', url);
    panel.replaceChildren();
    syncPanel();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }

  async function open(url, push) {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    try {
      const response = await fetch(url, { signal: request.signal, credentials: 'same-origin' });
      if (!response.ok) throw Error('Contact unavailable');
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      const detail = doc.querySelector('#outreach-panel > aside');
      if (!detail) throw Error('Contact unavailable');
      if (request.signal.aborted) return;
      panel.replaceChildren(detail);
      if (push) history.pushState(null, '', url);
      syncPanel();
      panel.querySelector('h2').focus({ preventScroll: true });
    } catch {
      if (!request.signal.aborted) location.assign(url);
    }
  }

  outreach.addEventListener('click', async (event) => {
    const link = event.target.closest('[data-outreach-contact], [data-close-outreach]');
    if (link && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (link.hasAttribute('data-close-outreach')) {
        const url = new URL(location.href);
        url.searchParams.delete('id');
        url.hash = '';
        close(url, true);
      } else {
        opener = link;
        const url = new URL(location.href);
        url.searchParams.set('id', link.dataset.outreachContact);
        url.hash = 'outreach-panel';
        open(url, true);
      }
      return;
    }
    if (!event.target.closest('[data-copy-draft]')) return;
    const draft = panel.querySelector('textarea');
    const status = panel.querySelector('[data-copy-status]');
    try {
      await navigator.clipboard.writeText(draft.value);
      status.textContent = 'Message copied.';
    } catch {
      draft.select();
      status.textContent = 'Message selected. Copy it with your keyboard.';
    }
  });

  outreach.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) panel.querySelector('[data-close-outreach]').click();
  });

  addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (url.searchParams.has('id')) open(url, false);
    else close(url, false);
  });
  syncPanel();
});
