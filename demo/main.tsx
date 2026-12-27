import {createRoot} from 'react-dom/client';
import {DialRoot} from 'dialkit';
import 'dialkit/styles.css';
import '../src/tokens.css';
import '../src/chart.css';
import './specimen.css';
import './gallery.css';
import {App} from './App';

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <DialRoot position="top-right" />
  </>,
);
