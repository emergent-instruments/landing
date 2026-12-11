document.addEventListener('DOMContentLoaded', () => {
  const link = document.querySelector('a[data-next-page]');
  const list =
    document.querySelector('[data-append-list]') ||
    document.querySelector('.work .scroll-table tbody');
  if (!link || !list || !window.IntersectionObserver) return;
  let busy = false;
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) load();
    },
    { rootMargin: '0px 0px 160px 0px' },
  );
  async function load() {
    if (busy) return;
    busy = true;
    observer.disconnect();
    link.textContent = 'Loading…';
    try {
      const response = await fetch(link.href, { credentials: 'same-origin' });
      if (!response.ok) throw Error('Page unavailable');
      const page = new DOMParser().parseFromString(
        await response.text(),
        'text/html',
      );
      const rows =
        page.querySelector('[data-append-list]') ||
        page.querySelector('.work .scroll-table tbody');
      if (!rows) throw Error('List unavailable');
      list.append(...Array.from(rows.children));
      const next = page.querySelector('a[data-next-page]');
      if (!next) {
        link.remove();
        return;
      }
      link.href = new URL(
        next.getAttribute('href'),
        response.url || location.href,
      ).href;
      link.textContent = 'Load more';
      observer.observe(link);
    } catch {
      link.textContent = 'Retry loading more';
    } finally {
      busy = false;
    }
  }
  link.addEventListener('click', (event) => {
    event.preventDefault();
    load();
  });
  observer.observe(link);
});
