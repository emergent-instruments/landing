import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// A keyed product detail can remount while the list stays in place.
let activeFrame;
export function WorkspaceDetailPortal({ title, onClose, children }) {
  const [body, setBody] = useState(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const host = parent.document;
    const frame = activeFrame ?? host.createElement('iframe');
    activeFrame = frame;
    frame.className = 'workspace-detail-frame';
    if (!frame.isConnected) host.body.append(frame);
    const doc = frame.contentDocument;
    if (!doc.head.hasChildNodes()) {
      for (const sheet of document.styleSheets) {
        const copy = doc.createElement('style');
        copy.textContent = Array.from(sheet.cssRules, rule => rule.cssText).join('\n');
        doc.head.append(copy);
      }
      doc.body.classList.add('admin-content');
      const style = doc.createElement('style');
      style.textContent = 'html,body{margin:0;height:100%}body.admin-content{padding:0;max-width:none}body .wb-panel{position:static;box-sizing:border-box;width:100%;height:100%;max-height:none;margin:0;border:0;border-radius:0}';
      doc.head.append(style);
    }
    function theme() {
      for (const key of ['theme','adminTheme']) doc.documentElement.dataset[key] = document.documentElement.dataset[key] || host.documentElement.dataset.theme || 'dark';
    }
    theme();
    const observer = new MutationObserver(theme);
    observer.observe(document.documentElement, { attributes: true });
    function outside(event) {
      const target = event.target;
      if (target.closest('[data-open-detail],[data-new-message]')) return;
      if (target.closest('.wb-row,[data-detail-row]') &&
          !target.closest('input,label,select,a,button:not(.wb-link),[data-independent-cell]')) return;
      close.current();
    }
    function escape(event) { if (event.key === 'Escape') close.current(); }
    function remove() { activeFrame = undefined; frame.remove(); }
    document.addEventListener('click', outside, true);
    host.addEventListener('click', outside, true);
    host.addEventListener('keydown', escape);
    doc.addEventListener('keydown', escape);
    window.addEventListener('pagehide', remove);
    setBody(doc.body);
    return () => {
      observer.disconnect();
      document.removeEventListener('click', outside, true);
      host.removeEventListener('click', outside, true);
      host.removeEventListener('keydown', escape);
      doc.removeEventListener('keydown', escape);
      window.removeEventListener('pagehide', remove);
      queueMicrotask(() => { if (!doc.body.hasChildNodes()) remove(); });
    };
  }, []);
  useLayoutEffect(() => {
    if (body) body.ownerDocument.defaultView.frameElement.title = title + ' details';
  }, [body,title]);
  return body && createPortal(children, body);
}
