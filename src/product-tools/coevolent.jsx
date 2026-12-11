import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import './src/react-app/index.css';
import { AdminDashboard } from './src/react-app/pages/AdminDashboard';
const root = document.getElementById('product-tool');
function select(view, id) {
  const url = new URL(parent.location.href);
  url.searchParams.set('tab', view);
  if (id) url.searchParams.set('id', id);
  else url.searchParams.delete('id');
  parent.history.replaceState(null, '', url);
  for (const a of parent.document.querySelectorAll('.view-nav a')) {
    if (new URL(a.href).searchParams.get('tab') === view)
      a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const summary = parent.document.querySelector('.mobile-views summary');
  const active = parent.document.querySelector('.view-nav [aria-current]');
  if (summary && active)
    summary.textContent = 'Workbench views · ' + active.textContent;
}
window.eiSelect = select;
function App() {
  const [view, setView] = useState(root.dataset.view);
  function go(path) {
    const url = new URL(path, location.href),
      next = url.pathname.split('/')[2] || 'overview';
    if (next === 'personas') {
      const catalog = new URL('/admin', parent.location.origin);
      catalog.searchParams.set('product','coevolent');
      catalog.searchParams.set('tab','personas');
      if (url.searchParams.has('id')) catalog.searchParams.set('id',url.searchParams.get('id'));
      parent.location.assign(catalog);
      return;
    }
    select(next, url.searchParams.get('id'));
    setView(next);
  }
  return <AdminDashboard pathname={'/admin/' + view} onNavigate={go} />;
}
createRoot(root).render(<App />);
