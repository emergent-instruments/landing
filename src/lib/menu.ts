// The only source of the terminal menu entries.
export type MenuEntry = {
  key: string;
  label: string;
  detail: string;
  href: string;
  external: boolean;
};

export type MenuSection = { title: string; entries: MenuEntry[] };

const readyRoom: MenuEntry = {
  key: "1",
  label: "READY ROOM",
  detail: "READYROOM.DEV",
  href: "https://readyroom.dev",
  external: true,
};

const kernle: MenuEntry = {
  key: "2",
  label: "KERNLE",
  detail: "KERNLE.AI",
  href: "https://kernle.ai",
  external: true,
};

export const homeMenu: MenuSection[] = [
  { title: "INSTRUMENTS", entries: [readyRoom, kernle] },
  {
    title: "ABOUT",
    entries: [{ key: "P", label: "PHILOSOPHY", detail: "PRINCIPLES OF EMERGENCE", href: "/philosophy", external: false }],
  },
];

export const philosophyMenu: MenuSection[] = [
  { title: "INSTRUMENTS", entries: [readyRoom, kernle] },
  {
    title: "MORE",
    entries: [
      {
        key: "M",
        label: "MANIFESTO",
        detail: "GITHUB",
        href: "https://github.com/emergent-instruments/philosophy",
        external: true,
      },
      { key: "H", label: "HOME", detail: "EMERGENTINSTRUMENTS.COM", href: "/", external: false },
    ],
  },
];

export function keyBindings(sections: MenuSection[]) {
  return Object.fromEntries(
    sections.flatMap((section) => section.entries).map((entry) => [entry.key.toLowerCase(), entry.href])
  );
}
