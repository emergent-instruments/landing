import { workbenchTypography } from './admin-typography.js';
import {
  brandHead,
  workbenchCorners,
  widthScriptIntegrity,
  scrollScriptIntegrity,
  rowsScriptIntegrity,
} from './admin-brand.js';
export const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
const fmt = new Intl.NumberFormat('en-US');
const date = (value, options) =>
  new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(
    new Date(value),
  );
const styles = `
${workbenchCorners}

/* Cloud · Rust · Ryugu, Sky on dark (ei/brand/README.md). Pairs are measured in RATIONALE.md. */
:root {
  --cloud: #edeae7; --rust: #8f5b41; --ryugu: #303030; --sky: #e6af8b;
  --bg: var(--cloud);
  --surface: #f7f5f3;
  --ink: var(--ryugu);
  --ink-2: #5d5955;
  --line: #d9d4cf;
  --accent: var(--rust);
  --mark: var(--rust);
  /* The selector is a dark instrument face on both pages */
  --panel: var(--ryugu);
  --panel-2: #3d3c3b;
  --panel-ink: var(--cloud);
  --panel-ink-2: #c4c0bc;
  --panel-line: #5a5754;
  --panel-accent: var(--sky);
  --tick: #6a6663;
  --radius: var(--ei-radius-lg);
  --wrap: 1160px;
}
:root:not([data-theme="light"]) {
    --bg: var(--ryugu);
    --surface: #3a3a3a;
    --ink: var(--cloud);
    --ink-2: #c4c0bc;
    --line: #4f4d4b;
    --accent: var(--sky);
    --mark: var(--sky);
    /* Raised, not sunk: the panel sits above the page */
    --panel: #3a3a3a;
    --panel-2: #454443;
    --panel-line: #5a5754;
    --tick: rgba(230, 175, 139, 0.38);
}


:root {color-scheme:light}
:root:not([data-theme="light"]) {color-scheme:dark}
.header-icon {display:inline-grid;place-items:center;flex:none;width:44px;height:44px;padding:0;cursor:pointer;background:transparent;color:var(--ink);border:1px solid var(--line);border-radius:var(--ei-radius-sm)}
.header-icon:hover {background:var(--surface);border-color:var(--accent)}
.header-icon svg {width:20px;height:20px}
.header-icon[aria-pressed="true"] .when-off,.header-icon[aria-pressed="false"] .when-on {display:none}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } *, *::before, *::after { transition: none !important; } }
body { margin: 0; background: var(--bg); color: var(--ink); -webkit-font-smoothing: antialiased; }
a { color: inherit; }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; border-radius: 6px; }
.wrap { width: 100%; max-width: var(--wrap); margin: 0 auto; padding: 0 24px; }

/* ---------- Header ---------- */
.top { border-bottom: 1px solid var(--line); }
.top .wrap { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 64px; }
.brand { display: inline-flex; align-items: center; gap: 11px; text-decoration: none; min-height: 44px; }
.brand svg { width: 28px; height: 28px; flex: none; color: var(--mark); }
.ei-name { white-space: nowrap; }


main.wrap { padding-bottom: 64px; }
.title,.pair { display:flex; align-items:baseline; justify-content:space-between; gap:16px; }
.title { margin:clamp(28px,4vw,52px) 0 24px; }
h1,h2,p,dl,dd,figure { margin:0; }
.muted { color:var(--ink-2); }
.instrument { background:var(--panel); color:var(--panel-ink); border:1px solid var(--panel-line); border-radius:var(--radius); overflow:hidden; }
.scale { height: 18px; border-bottom: 1px solid var(--panel-line);
  background:
    repeating-linear-gradient(90deg, var(--tick) 0 1px, transparent 1px 80px) 0 0 / 100% 100%,
    repeating-linear-gradient(90deg, var(--panel-line) 0 1px, transparent 1px 16px) 0 100% / 100% 45% no-repeat;
}
.product { display:grid; grid-template-columns:.85fr 1.5fr 1.5fr; gap:32px; margin:0 28px; padding:24px 0; }
.product + .product,.pair + .pair { border-top:1px solid var(--panel-line); }
.pair { padding:4px 0; }
.pair:first-child { padding-top:0; }
.instrument .muted,.barcol,.bar.zero b { color:var(--panel-ink-2); }
.bars { height:5.5rem; display:flex; padding:0; list-style:none; margin:1.75rem 0 0; }
.barcol { flex:1; display:grid; grid-template-rows:1fr auto; text-align:center; }
.track { display:flex; align-items:flex-end; justify-content:center; border-bottom:1px solid var(--panel-line); }
.bar { position:relative; display:block; width:68%; max-width:28px; background:var(--panel-accent); }
.bar b { position:absolute; bottom:calc(100% + 2px); left:50%; transform:translateX(-50%); color:var(--panel-ink); }
.sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; border:0; }
.login { max-width:440px; margin:clamp(28px,4vw,52px) 0; }
.login h1 { margin-bottom:24px; }
.login form { padding:24px; border:1px solid var(--line); border-radius:var(--radius); background:var(--surface); }
.login p { overflow-wrap:anywhere; margin-bottom:16px; }
.login a { display:inline-block; margin-top:16px; color:var(--accent); }
label,.login input { display:block; }
.login input:not([type=hidden]) { width:100%; margin:8px 0 16px; padding:10px 12px; border:1px solid var(--ink-2); border-radius:var(--ei-radius-sm); background:var(--bg); color:var(--ink); }
button { cursor:pointer; min-height:44px; border:0; border-radius:var(--ei-radius-sm); }
.submit { background:var(--accent); color:var(--bg); padding:8px 16px; }
.plain { color:var(--ink-2); background:transparent; padding:10px 12px; }
.plain:hover { background:var(--surface); color:var(--ink); }
.error { color:var(--accent); }
@media(max-width:800px) {
.product { grid-template-columns:1fr 1fr; gap:16px 32px; }
.product h2 { grid-column:1/-1; }
.title { display:block; }
.title p { margin-top:8px; }
}
@media(max-width:680px) {
.wrap { padding:0 16px; }
.brand { gap:9px; }
.brand svg { width:22px; height:22px; }
.product { margin:0 16px; }
}
@media(max-width:520px) { .product { grid-template-columns:1fr; } }
`;
export function layout(title, content, signedIn = false) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${brandHead}${signedIn ? `<script src="/_site/admin-width.js" integrity="${widthScriptIntegrity}"></script><script defer src="/_site/admin-rows.js" integrity="${rowsScriptIntegrity}"></script><script defer src="/_site/admin-scroll.js" integrity="${scrollScriptIntegrity}"></script>` : ''}<title>${title} | Emergent Instruments</title><style>${styles}html[data-full-width] .top .wrap,html[data-full-width] main.wrap,html[data-full-width] .research {max-width:none}
.header-actions {display:flex;align-items:center;gap:1rem;margin-inline-start:auto}
@media(max-width:470px){.top .wrap {flex-wrap:wrap;gap:.3rem .6rem;padding-block:.5rem}.header-actions{gap:.65rem}}
.workspace-label{margin-right:auto;border-left:1px solid var(--line);padding-left:1rem;color:var(--ink-2)}@media(max-width:520px){.workspace-label{display:none}}
@media(forced-colors:none){
  .admin-select {
    display:inline-grid;
    grid-template-columns:minmax(0,1fr);
    align-items:center;
  }
  .admin-select > select {
    grid-area:1/1;
    appearance:none;
    min-width:0;
    padding-inline-end:38px;
  }
  .admin-select::after {
    content:'';
    grid-area:1/1;
    justify-self:end;
    width:7px;
    height:7px;
    margin-inline-end:15px;
    margin-block-start:-4px;
    border-right:1.5px solid var(--ink-2);
    border-bottom:1.5px solid var(--ink-2);
    transform:rotate(45deg);
    pointer-events:none;
  }
}
.pager,.actions,.filterbar {display:flex;flex-wrap:wrap;align-items:center;gap:.7rem 1.2rem}
.workspace-nav {display:flex;gap:clamp(.5rem,2vw,1.75rem);overflow-x:auto;border-bottom:1px solid var(--line)}
.workspace-nav a,.view-nav a {text-decoration:none;color:var(--ink-2)}
.workspace-nav a {white-space:nowrap;padding:.9rem .25rem;border-bottom:3px solid transparent}
.workspace-nav a[aria-current] {color:var(--accent);border-color:var(--accent)}
.workbench {display:grid;grid-template-columns:11rem minmax(0,1fr);gap:clamp(1rem,3vw,2.5rem);align-items:start}
.workbench-sidebar {padding:1.5rem 1rem 1.5rem 0;border-right:1px solid var(--line);position:sticky;top:0}
.view-nav {display:grid;gap:.25rem}
.view-nav a {padding:.65rem .8rem;border-inline-start:3px solid transparent}
.view-nav a:hover,.workspace-nav a:hover {color:var(--ink)}
.view-nav [aria-current] {color:var(--accent);background:var(--surface);border-color:var(--accent)}
.workbench-content {min-width:0}.tool-frame{display:block;width:100%;height:calc(100dvh - 9rem);min-height:36rem;border:0;margin-top:1rem}
.mobile-views {display:none}
@media(max-width:760px) {
  .workbench {display:block}
  .workbench-sidebar {position:static;padding:.5rem 0;border:0;border-bottom:1px solid var(--line)}
  .desktop-views {display:none}
  .mobile-views {display:block}
  .mobile-views summary {cursor:pointer;padding:.55rem 0}
  .workspace-nav {gap:.65rem}
}
.work h1 {margin:0 0 1rem}.work {padding:1.5rem 0 3rem}.work table {border-collapse:collapse;width:100%}.work td,.work th {padding:.7rem;text-align:left;border-bottom:1px solid var(--line)}.scroll-table {overflow-x:auto}
.work a {color:var(--accent)}.work aside,.work details {background:var(--surface);border:1px solid var(--line);padding:1rem;margin:1rem 0}.work dt {color:var(--ink-2)}.work dd {margin:0 0 .7rem;overflow-wrap:anywhere}.counts {display:flex;gap:2.5rem;flex-wrap:wrap;margin:1rem 0}.counts dd {margin:0}.work .pager,.work .actions {margin:1rem 0}.research {max-width:none;margin:0}.research .counts {padding:1rem;border-block:1px solid var(--line)}@media(max-width:640px){.work .counts{gap:1rem}}
.outreach-filter label {display:grid;gap:.3rem}.outreach-filter {align-items:end}.outreach-count {color:var(--ink-2)}
.outreach-split {display:grid;grid-template-columns:minmax(0,1fr);gap:1rem;align-items:start}
.outreach-results {min-width:0}
.workspace-detail-frame {position:fixed;inset:0 0 0 auto;z-index:30;width:min(42rem,calc(100% - 24px));height:100%;border:0;border-left:1px solid var(--line);background:var(--surface);box-shadow:-8px 0 32px #0003}
#outreach-panel {position:fixed;inset:0 0 0 auto;z-index:30;width:min(42rem,calc(100% - 24px));overflow:auto;overscroll-behavior:contain;background:var(--surface);color:var(--ink);border-left:1px solid var(--line);box-shadow:-8px 0 32px #0003}
.work #outreach-panel > aside {border:0;margin:0;padding:clamp(16px,3vw,32px);border-radius:0}
#outreach-panel > aside > h2 {margin:0 0 1rem}
#outreach-panel > aside > section {margin-block:1rem}

.work .outreach-detail {margin:0}.outreach-detail-heading {display:flex;justify-content:space-between;align-items:baseline;gap:.8rem}.outreach-detail h2 {margin:0;overflow-wrap:anywhere}
.outreach-detail label {display:block;margin-bottom:.45rem}.outreach-detail textarea {width:100%;min-height:9rem;resize:vertical;padding:.65rem;background:var(--surface);color:var(--ink);border:1px solid var(--line);box-sizing:border-box}
.outreach-channels {margin:0;padding-inline-start:1.2rem}.outreach-channels li + li {margin-top:.45rem}.outreach-channels li span {color:var(--ink-2)}
.outreach-results th a {white-space:nowrap}.outreach-results tr:has([aria-current]) {background:var(--surface)}.outreach-sr {position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}

${workbenchTypography}
.admin-card {display:grid;gap:1rem;min-width:0;padding:clamp(1rem,2vw,1.75rem);background:var(--surface);border:1px solid var(--line);border-radius:var(--radius)}
.instrument + .admin-card,.admin-card + .admin-card {margin-top:clamp(1.25rem,2.5vw,2rem)}
.work .simulation-details {margin:0;border:0;border-top:1px solid var(--line);padding:1rem 0 0}.simulation-details summary {cursor:pointer}.simulation-prompt {white-space:pre-wrap;max-height:14rem;overflow:auto}.roster-form,.roster-form label {display:grid;gap:.5rem;min-width:0}.roster-form {gap:1rem;padding-top:1rem}.roster-form :is(textarea,select){width:100%;box-sizing:border-box}.roster-form textarea {padding:.65rem;font:inherit;background:var(--bg);color:var(--ink);border:1px solid var(--line);resize:vertical}.roster-form .roster-confirm {display:flex;align-items:baseline}.roster-confirm input {width:auto}
.admin-card > p {max-width:78ch}
.admin-card .setup-prompt {padding:1rem 1.25rem;background:var(--bg);border-inline-start:3px solid var(--accent);border-radius:var(--ei-radius-xs);overflow-wrap:anywhere;user-select:all}
.card-actions,.grant-list li {display:flex;align-items:center;flex-wrap:wrap;gap:.75rem}
.admin-card button,.login .card-actions button {padding:.55rem 1rem}
.admin-card a.submit {display:inline-flex;align-items:center;min-height:44px;padding:.55rem 1rem;border-radius:var(--ei-radius-sm);text-decoration:none}
.admin-card .filterbar {align-items:end}

.grant-list {list-style:none;padding:0;margin:0}
.grant-list li {justify-content:space-between;overflow-wrap:anywhere;padding:.75rem 0}
.grant-list li + li {border-top:1px solid var(--line)}
.agent-products {display:grid;gap:.45rem;margin:0 0 1rem;border:1px solid var(--line);border-radius:var(--ei-radius-sm);padding:.75rem 1rem}
.agent-products label {display:flex;align-items:center;gap:.5em}
.agent-products input[type=checkbox] {width:1rem;min-height:0;margin:0}
.outreach-count {margin:1rem 0 .75rem}
.work > .filterbar + p,.work > p + .scroll-table {margin-top:1rem}

/* Align fields and actions along the bottom of each wrapped filter row. */
.work .filterbar {align-items:flex-end;gap:.75rem 1rem}
.filterbar > label:not(.sent-filter), .roster-form label:not(.roster-confirm) {
  display:grid;gap:.375rem;min-width:0;max-width:100%;
}
.work :is(input:not([type=hidden],[type=checkbox],[type=radio]),select,textarea) {
  box-sizing:border-box;min-width:0;max-width:100%;min-height:44px;margin:0;
  padding:.5rem .75rem;color:var(--ink);background:var(--surface);
  border:1px solid var(--ink-2);border-radius:var(--ei-radius-sm);
}
.work .admin-select {min-width:0;max-width:100%}
.work .admin-select select {width:100%;padding-inline-end:38px}
.work textarea {width:100%;resize:vertical}
.work button,.agent-setup button {padding:.5rem .875rem}
.work button:not(.submit) {color:var(--ink);background:var(--surface);border:1px solid var(--ink-2)}
.work button:not(.submit):hover {border-color:var(--accent)}
.work .sent-filter {min-height:44px}
.work input[type=checkbox] {accent-color:var(--accent)}
.work .roster-confirm {display:flex;align-items:flex-start;gap:.5rem}
.roster-confirm input[type=checkbox] {flex:none;width:1rem;height:1rem;margin:.2rem 0 0;padding:0}
.work :is(aside,details) {border-radius:var(--radius)}
.work .admin-card > details {margin:0}
.work .simulation-details {border-radius:0}
.work summary {cursor:pointer}
.work td,.work th {vertical-align:top}
.work th:first-child,.work td:first-child {padding-inline-start:0}
.work td:last-child,.work th:last-child {padding-inline-end:0}
.work .scroll-table {min-width:0;max-width:100%;border:1px solid var(--line);border-radius:var(--ei-radius-md)}
.work .scroll-table :is(th,td):first-child {padding-inline-start:.7rem}
.work .scroll-table :is(th,td):last-child {padding-inline-end:.7rem}
.work .scroll-table tbody tr:last-child td {border-bottom:0}
.workspace-detail-frame,#outreach-panel {border-radius:var(--ei-radius-lg) 0 0 var(--ei-radius-lg)}
.work .counts dd {--ei-type:var(--ei-metric)}
.work .counts dt {--ei-type:var(--ei-caption)}
.work .counts {align-items:flex-start}
.work .pager:empty {display:none}
.work .scroll-table + p {margin-top:1rem}
.workbench-content > .title {margin-top:1.5rem}
@media(max-width:520px) {
  .work .filterbar {display:grid;grid-template-columns:minmax(0,1fr);gap:.75rem}
  .filterbar > :is(button,a) {justify-self:start}
  .filterbar .sent-filter {min-height:32px}
  .work .filterbar :is(input:not([type=checkbox],[type=hidden]),select) {width:100%}
  .workbench-content > .title {margin-top:1rem}
}
</style></head><body><header class="top"><div class="wrap"><a class="brand" href="/" aria-label="Emergent Instruments, home"><svg aria-hidden="true" viewBox="0 0 240 240"><path fill="currentColor" d="M0 0H80V40H40V100H68V140H40V200H120V240H0ZM240 240H160V200H200V140H172V100H200V40H120V0H240ZM100 116H140V184H100ZM96 80a24 24 0 1 0 48 0a24 24 0 1 0 -48 0Z"/></svg><span class="ei-name">Emergent Instruments</span></a>${signedIn ? '<span class="workspace-label">Admin workspace</span>' : ''}<div class="header-actions"><button type="button" class="header-icon" data-theme-toggle aria-label="Dark mode" aria-pressed="true" title="Switch to light mode"><svg class="when-on" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg><svg class="when-off" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.7 13.1A8.8 8.8 0 0 1 10.9 3.3a8.8 8.8 0 1 0 9.8 9.8Z"/></svg></button>${signedIn ? '<button type="button" class="header-icon" id="workspace-width" aria-label="Full width" aria-pressed="false" title="Use full width"><svg class="when-off" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5v14M22 5v14M4.5 12h15M8 8.5 4.5 12 8 15.5m8-7 3.5 3.5-3.5 3.5"/></svg><svg class="when-on" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5v14M17 5v14M1 12h4m-3-3 3 3-3 3m21-3h-4m3-3-3 3 3 3"/></svg></button><form method="post" action="/admin/logout"><button class="plain">Sign out</button></form>' : ''}</div></div></header><main class="wrap">${content}</main></body></html>`;
}
export function signIn(email, error = '', next = '/admin') {
  const field = email
    ? `<p>If ${escape(email)} has admin access, check your inbox for a code from Blobjot.</p><input type="hidden" name="email" value="${escape(email)}"><label for="code">Six-digit code</label><input id="code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required>`
    : '<label for="email">Admin email</label><input id="email" type="email" name="email" autocomplete="email" required>';
  return layout(
    'Admin sign-in',
    `<div class="login"><h1>Admin sign-in</h1><form method="post" action="/admin/${email ? 'verify' : 'code'}"><input type="hidden" name="next" value="${escape(next)}">${field}${error ? '<p role="alert" class="error">' + error + '</p>' : ''}<button class="submit">${email ? 'Sign in' : 'Email a code'}</button></form>${email ? '<a href="/admin">Request another code</a>' : ''}</div>`,
  );
}
function plot(product, max, now) {
  const bars = product.days
    .map(({ day, n }, index) => {
      const today = index === product.days.length - 1;
      const weekday = today ? 'Today' : date(day, { weekday: 'short' });
      const cutoff = today
        ? ', through ' +
          date(now, { hour: 'numeric', minute: '2-digit' }) +
          ' UTC'
        : '';
      const label =
        date(day, { month: 'short', day: 'numeric' }) +
        ': ' +
        fmt.format(n) +
        cutoff;
      return `<li class="barcol"><span class="sr-only">${label}</span><div class="track" aria-hidden="true"><span class="bar${n === 0 ? ' zero' : ''}" style="height:${(100 * n) / max}%"><b aria-hidden="true">${fmt.format(n)}</b></span></div><span aria-hidden="true">${weekday}</span></li>`;
    })
    .join('');
  return `<figure><figcaption>${product.series} <span class="muted">· ${date(product.days[0].day, { month: 'short', day: 'numeric' })}–${date(product.days[6].day, { month: 'short', day: 'numeric' })}</span></figcaption><ol class="bars" role="list">${bars}</ol></figure>`;
}
export function dashboard(products, now, heading = 'Product activity') {
  const max = Math.max(
    1,
    ...products.flatMap((p) => (p.days || []).map((d) => d.n)),
  );
  const asOf = date(now, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  const start = date(now.getTime() - 6 * 86400000, {
    month: 'short',
    day: 'numeric',
  });
  const sections = products
    .map(
      (product) =>
        `<section class="product" aria-labelledby="product-${product.name.replaceAll(' ', '')}"><h2 id="product-${product.name.replaceAll(' ', '')}">${product.name}</h2>${
          product.error
            ? '<p>' + product.error + '</p>'
            : '<dl>' +
              product.metrics
                .map(
                  ([k, v]) =>
                    '<div class="pair"><dt>' +
                    k.replace(', 7 days', ' since ' + start) +
                    '</dt><dd>' +
                    fmt.format(v) +
                    '</dd></div>',
                )
                .join('') +
              '</dl>' +
              plot(product, max, now)
        }</section>`,
    )
    .join('');
  return `<div class="title"><h1>${escape(heading)}</h1><p class="muted">Through ${asOf} UTC</p></div><div class="instrument"><div class="scale" aria-hidden="true"></div>${sections}</div>`;
}
