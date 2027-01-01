import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import Guard from './Guard';
import './style.css';

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><Guard fallback={<p style={{padding:'3rem',fontFamily:'system-ui'}}>Something went wrong. <a href="/">Reload Chromatic 38</a>. Your saved palettes are safe.</p>}><BrowserRouter><App /></BrowserRouter></Guard></React.StrictMode>);
