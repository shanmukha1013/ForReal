import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import useAuthStore from './store/useAuthStore';
import './index.css';

// Before the first render, so that pages find the session already on its way.
useAuthStore.getState().checkAuth();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
