import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Before App so the first render already has the user's language
import './i18n';
import App from './App.tsx';
import 'bootstrap/dist/css/bootstrap.css';
// After Bootstrap so the ProTube tokens override its variables.
import './styles/theme.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
