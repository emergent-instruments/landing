document.addEventListener('DOMContentLoaded', () => {
  const panel = document.querySelector('[data-record-panel]');
  if (!panel) return;
  const links = 'a[data-open-detail]';
  let pending;
  let opener;

  function syncPanel() {
    const selected = new URL(location.href).searchParams.get('id');
    document.querySelectorAll(links).forEach((link) => {
      if (new URL(link.href).searchParams.get('id') === selected) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    panel.hidden = !panel.firstElementChild;
    const copy = panel.querySelector('[data-copy-draft]');
    if (copy && navigator.clipboard) copy.hidden = false;
  }

  function close(url, push, restoreFocus = true) {
    pending?.abort();
    pending = null;
    if (push) history.pushState(null, '', url);
    panel.replaceChildren();
    syncPanel();
    if (restoreFocus && opener?.isConnected) opener.focus({ preventScroll: true });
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
      pending = null;
      panel.replaceChildren(detail);
      panel.scrollTop = 0;
      if (push) history.pushState(null, '', url);
      syncPanel();
      panel.focus({ preventScroll: true });
    } catch {
      if (!request.signal.aborted) location.assign(url);
    }
  }

  document.addEventListener('click', async (event) => {
    const link = event.target.closest(links + ', [data-close-outreach]');
    if (link && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (link.hasAttribute('data-close-outreach')) {
        const url = new URL(location.href);
        url.searchParams.delete('id');
        url.hash = '';
        close(url, true);
      } else {
        opener = link;
        const url = new URL(link.href);
        open(url, true);
      }
      return;
    }
    if (!panel.contains(event.target) && (!panel.hidden || pending)) {
      // The delegated row handler activates its link even when a cell was clicked.
      if (event.target.closest('tr')?.querySelector(links) && !event.target.closest('input,button,select,a,label')) return;
      const url = new URL(location.href);
      url.searchParams.delete('id');
      url.hash = '';
      close(url, !panel.hidden, false);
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

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) panel.querySelector('[data-close-outreach]').click();
  });

  addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (url.searchParams.has('id')) open(url, false);
    else close(url, false);
  });
  syncPanel();
});
