// Shared by the workbench shell, sign-in, and both embedded product clients.
// Inherited role tokens also cover text rendered later in dialogs and menus.
export const workbenchTypography = `
@font-face {font-family:Inter; font-weight:100 900; font-display:swap; src:url(/_site/fonts/inter-latin-wght-normal.woff2) format("woff2")}
@font-face {font-family:Saira; font-weight:600; font-display:swap; src:url(/_site/fonts/saira-latin-600-normal.woff2) format("woff2")}
@font-face {font-family:Rajdhani; font-weight:700; font-display:swap; src:url(/_site/fonts/rajdhani-latin-700-normal.woff2) format("woff2")}

:root {
  --ei-wordmark: 700 1.125rem/1 Rajdhani, sans-serif;
  --ei-title: 600 2rem/1.15 Saira, sans-serif;
  --ei-heading: 600 1.25rem/1.3 Saira, sans-serif;
  --ei-metric: 600 1.5rem/1.2 Saira, sans-serif;
  --ei-body: 400 .9375rem/1.5 Inter, system-ui, sans-serif;
  --ei-emphasis: 600 .9375rem/1.5 Inter, system-ui, sans-serif;
  --ei-caption: 400 .8125rem/1.4 Inter, system-ui, sans-serif;
  --ei-code: 400 .8125rem/1.5 ui-monospace, monospace;
  font-size:100% !important;
}
tr:has(input[data-sent-key]:checked) > td:not(:has(input[data-sent-key])), .out:has(input[data-sent-key]:checked) > span {opacity:.62}
body input[type=checkbox][data-sent-key], body .sent-filter input[type=checkbox] {width:1rem;height:1rem;min-height:0;margin:0;padding:0;cursor:pointer}
body .sent-filter {display:inline-flex;align-items:center;gap:.45rem;cursor:pointer}
tr:has([data-open-detail]), [data-detail-row] {cursor:pointer}
tr:has([data-open-detail]):hover, [data-detail-row]:hover {background-color:color-mix(in srgb,currentColor 5%,transparent)}
body {--ei-type:var(--ei-body)}
:where(button, input, select, textarea, option) {--ei-type:var(--ei-body)}
:where(button, summary, th, b, strong, em, i, figcaption, h3, h4, h5, h6,
  .workspace-nav, .view-nav, .workspace-label, .wb-strong, .act-name, .name,
  .pair dd, .tabs a[aria-current], .ptabs button[aria-selected=true]) {--ei-type:var(--ei-emphasis)}
:where(small, time, footer, .muted, .hint, .seg, .wb-sub, .wb-count, .count,
  .pill, .badge, .barcol, .act-sub, .act-secondary, .act-when, .act-label,
  .wb-summary-card dt, .group-num, .detail dt, .opt dt) {--ei-type:var(--ei-caption)}
:where(h1, [role=heading][aria-level="1"]) {--ei-type:var(--ei-title)}
:where(h2, .panel-title h2) {--ei-type:var(--ei-heading)}
:where(.score-num, .rank, .act-big, .page-readout strong, .wb-summary-card dd > strong) {--ei-type:var(--ei-metric)}
:where(code, pre, kbd, samp, .wb-pre) {--ei-type:var(--ei-code)}
.ei-name {--ei-type:var(--ei-wordmark); --ei-tracking:.06em; --ei-case:uppercase}

/* Pinned product styles include inline typography. Apply only type properties
   here so their interaction states, colors, and layouts stay product-owned. */
@layer ei-workbench-type {
  body, body :where(*:not(svg, svg *)), svg text, svg tspan {
    font:var(--ei-type) !important;
    letter-spacing:var(--ei-tracking, normal) !important;
    text-transform:var(--ei-case, none) !important;
    font-variant-numeric:tabular-nums !important;
  }
  :where(input, textarea)::placeholder {font:inherit !important; letter-spacing:inherit !important}
  ::file-selector-button {font:inherit !important}
}
`;
