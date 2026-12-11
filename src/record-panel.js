import { outreachScriptIntegrity } from './admin-brand.js';

export function recordPanel(content = '') {
  return `<div id="outreach-panel" data-record-panel tabindex="-1"${content ? '' : ' hidden'}>${content}</div>
    <script defer src="/_site/ei-outreach.js" integrity="${outreachScriptIntegrity}"></script>`;
}
