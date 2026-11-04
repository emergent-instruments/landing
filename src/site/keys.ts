const TEXT_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export type KeyBindings = Record<string, string>;

type KeyPress = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  targetTag: string;
  isContentEditable: boolean;
};

// Returns the destination of a terminal key press, or null when the key must do nothing.
export function resolveKey(
  bindings: KeyBindings,
  { key, ctrlKey, metaKey, altKey, targetTag, isContentEditable }: KeyPress
) {
  if (ctrlKey || metaKey || altKey) return null;
  if (TEXT_TAGS.has(targetTag) || isContentEditable) return null;
  return bindings[key.toLowerCase()] ?? null;
}
