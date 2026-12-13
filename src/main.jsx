// Inter is served from perdoor itself (no Google Fonts), so no visitor data goes to a third party.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import { loadSponsors } from './lib/sponsors.js';

// Start fetching sponsors right away so sponsor screens never wait or flash.
loadSponsors();

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
