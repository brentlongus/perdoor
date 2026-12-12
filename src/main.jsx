import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { loadSponsors } from './lib/sponsors.js';

// Start fetching sponsors right away so sponsor screens never wait or flash.
loadSponsors();

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
