"use client";

import { useEffect } from "react";
import { resolveKey, type KeyBindings } from "./keys";

// Adds one-key shortcuts to a terminal screen. Every destination is also a link.
export default function TerminalKeys({ bindings }: { bindings: KeyBindings }) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat) return;
      const target = event.target instanceof HTMLElement ? event.target : document.body;
      const href = resolveKey(bindings, {
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        targetTag: target.tagName,
        isContentEditable: target.isContentEditable,
      });
      if (!href) return;
      event.preventDefault();
      window.location.assign(href);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bindings]);
  return null;
}
