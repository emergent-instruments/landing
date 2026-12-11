import React, { useEffect, useRef, useState } from 'react';

function ScrollRows({ items, render, container }) {
  const [limit, setLimit] = useState(50);
  const ref = useRef(null);
  const more = items.length > limit;
  useEffect(() => {
    if (!more || !ref.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          setLimit((value) => value + 50);
        }
      },
      { rootMargin: '0px 0px 150px 0px' },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [limit, more]);
  const button = more && (
    <button type="button" ref={ref} onClick={() => setLimit(limit + 50)}>
      Load more
    </button>
  );
  const marker =
    container === 'tbody' ? (
      <tr>
        <td colSpan={100}>{button}</td>
      </tr>
    ) : container === 'ol' || container === 'ul' ? (
      <li>{button}</li>
    ) : (
      button
    );
  return (
    <>
      {items.slice(0, limit).map((item, i) => render(item, i, items))}
      {more && marker}
    </>
  );
}
export function scrollRows(items, render, container) {
  const first = items[0];
  return (
    <ScrollRows
      key={
        first?.id ??
        first?.accountId ??
        first?.orgId ??
        first?.version ??
        String(first?.[0] ?? '')
      }
      items={items}
      render={render}
      container={container}
    />
  );
}
