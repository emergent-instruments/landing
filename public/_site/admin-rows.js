// Delegate to the existing detail link or button, including for appended rows.
document.addEventListener('click', (event) => {
  if (
    event.defaultPrevented ||
    event.button ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey
  )
    return;
  const target = event.target;
  if (
    !(target instanceof Element) ||
    target.closest(
      'a,button,input,textarea,select,label,summary,form,[role=button],[role=link],[contenteditable=true]',
    )
  )
    return;
  const row = target.closest('tbody tr,[data-detail-row]');
  const opener = row?.querySelector('[data-open-detail]');
  if (opener && !opener.disabled && !window.getSelection()?.toString())
    opener.click();
});

document.addEventListener('change', async (event) => {
  const box = event.target;
  if (!(box instanceof HTMLInputElement) || !box.dataset.sentProduct) return;
  const { sentProduct: product, sentKey: key } = box.dataset;
  const checked = box.checked;
  box.disabled = true;
  try {
    const response = await fetch('/admin/outreach-sent', {
      method: 'POST',
      body: new URLSearchParams({ product, key, sent: checked ? '1' : '0' }),
    });
    if (response.status !== 204) throw Error();
    if (product === 'ready-room') {
      document.dispatchEvent(
        new CustomEvent('outreach-saved', { detail: { key, checked } }),
      );
    } else if (new URL(location.href).searchParams.get('hideSent') === '1') {
      const url = new URL(location.href);
      url.searchParams.delete('page');
      if (
        url.searchParams.get('id') ===
        box.closest('tr')?.querySelector('[data-outreach-contact]')?.dataset
          .outreachContact
      )
        url.searchParams.delete('id');
      location.replace(url);
    }
  } catch {
    box.checked = !checked;
    window.alert('Outreach status could not be saved. Try again.');
  } finally {
    box.disabled = false;
  }
});
