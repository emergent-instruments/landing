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
