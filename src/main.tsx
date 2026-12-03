import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { WorkStackProvider } from './store/WorkStackContext';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WorkStackProvider>
      <App />
    </WorkStackProvider>
  </React.StrictMode>,
);
