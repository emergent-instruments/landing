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
    document.getElementById('copy-agent-prompt')?.addEventListener('click', async () => {
      const prompt = document.getElementById('agent-prompt');
      const status = document.getElementById('agent-copy-status');
      try {
        await navigator.clipboard.writeText(prompt.textContent);
        status.textContent = 'Setup prompt copied.';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(prompt);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        status.textContent = 'Prompt selected. Use your device’s copy command.';
      }
    });
    const control = document.getElementById('workspace-width');
    if (!control) return;
    function setWidth(full) {
      root.toggleAttribute('data-full-width', full);
      control.setAttribute('aria-pressed', String(full));
      control.title = full ? 'Use standard width' : 'Use full width';
    }
    setWidth(root.hasAttribute('data-full-width'));
    control.addEventListener('click', () => {
      const full = !root.hasAttribute('data-full-width');
      setWidth(full);
      try {
        localStorage.setItem(key, String(full));
      } catch {}
    });
    window.addEventListener('storage', (event) => {
      if (event.key !== key && event.key !== null) return;
      setWidth(event.newValue === 'true');
    });
  });
})();
