import Intro from './components/Intro';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/index.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App /><Intro /></StrictMode>);

if (location.hostname.endsWith('.netlify.app')) document.documentElement.classList.add('netlify-badge');
