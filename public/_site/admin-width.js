(() => {
  const root = document.documentElement;
  const key = 'ei-admin-full-width';
  try {
    root.toggleAttribute(
      'data-full-width',
      localStorage.getItem(key) === 'true',
    );
  } catch {
    // The toggle also works when the browser disables persistent storage.
  }
  document.addEventListener('DOMContentLoaded', () => {
    const control = document.getElementById('workspace-width');
    if (!control) return;
    control.checked = root.hasAttribute('data-full-width');
    control.addEventListener('change', () => {
      root.toggleAttribute('data-full-width', control.checked);
      try {
        localStorage.setItem(key, String(control.checked));
      } catch {}
    });
    window.addEventListener('storage', (event) => {
      if (event.key !== key && event.key !== null) return;
      control.checked = event.newValue === 'true';
      root.toggleAttribute('data-full-width', control.checked);
    });
  });
})();
