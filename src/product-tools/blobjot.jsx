import React from 'react';
import { createRoot } from 'react-dom/client';
import './src/client/styles.css';
import { OperatorUsers } from './src/client/operator/Users';
import { OperatorActivation } from './src/client/operator/Activation';
import { createHttpWaitlistClient } from './src/client/api/waitlist';
const root = document.getElementById('product-tool');
const fetchApi = (path, options) =>
  fetch(path.replace('/api/', '/admin/tools/blobjot/api/'), options);
const client = createHttpWaitlistClient(fetchApi);
const access = {
  getSession: async () => {
    const response = await fetchApi('/api/session');
    if (!response.ok) throw Error('Session expired');
    return response.json();
  },
};
const View =
  root.dataset.view === 'activation' ? OperatorActivation : OperatorUsers;
createRoot(root).render(<View client={client} access={access} />);
