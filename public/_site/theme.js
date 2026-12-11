// Ei pages and same-origin product frames share this preference.
(() => {
  const key = 'ei.site.theme';
  const root = document.documentElement;
  function updateButton() {
    const button = document.querySelector('[data-theme-toggle]');
    if (button) {
      const dark = root.dataset.theme === 'dark';
      button.setAttribute('aria-pressed', String(dark));
      button.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    }
  }
  function apply(value) {
    const theme = value === 'light' ? 'light' : 'dark';
    root.dataset.theme = theme;
    root.dataset.adminTheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#303030' : '#edeae7';
    updateButton();
  }
  let initial;
  try {
    initial = window.parent !== window ? window.parent.document.documentElement.dataset.theme : localStorage.getItem(key);
  } catch { /* Dark is the default when storage is unavailable. */ }
  apply(initial);
  document.addEventListener('DOMContentLoaded', updateButton);
  document.addEventListener('click', event => {
    if (!event.target.closest('[data-theme-toggle]')) return;
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(theme);
    try { localStorage.setItem(key, theme); } catch { /* Keep the current page usable. */ }
    document.querySelectorAll('iframe.tool-frame').forEach(frame => {
      frame.contentWindow?.postMessage({eiTheme: theme}, location.origin);
    });
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  window.addEventListener('message', event => {
    if (window.parent !== window && event.source === window.parent && event.origin === location.origin && ['dark','light'].includes(event.data?.eiTheme)) apply(event.data.eiTheme);
  });
})();
