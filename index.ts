import './src/utils/splashGate';
import { createElement } from 'react';
import { registerRootComponent } from 'expo';

import App from './App';
import ErrorBoundary from './src/components/ErrorBoundary';

function AppWithErrorBoundary() {
  return createElement(ErrorBoundary, null, createElement(App));
}

registerRootComponent(AppWithErrorBoundary);
