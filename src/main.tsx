import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toasty, TooltipProvider } from '@cloudflare/kumo';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TooltipProvider delay={350}>
      <Toasty>
        <App />
      </Toasty>
    </TooltipProvider>
  </StrictMode>,
);
