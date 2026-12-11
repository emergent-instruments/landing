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
