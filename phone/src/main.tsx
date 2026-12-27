// First, because Milo's screens look for `window.milo` as they load.
import './bridge';
import React from 'react';
import { createRoot } from 'react-dom/client';
import 'virtual:milo-styles';
import './phone.css';
import { ErrorBoundary } from '../../src/renderer/src/components/ui';
import { MiloProvider } from '../../src/renderer/src/state';
import { App } from './App';
import { start } from './bridge';

void start();
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <MiloProvider>
        <App />
      </MiloProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
