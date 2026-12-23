// What delete-account.html loads: the app's own type and styles, then the page (deleteaccount.ts).
import '@fontsource-variable/red-hat-text/wght.css';
import '@fontsource-variable/red-hat-display/wght.css';
import '../styles.css';
import { applyTextScale } from '../textscale';
import { start } from './deleteaccount';

applyTextScale();
addEventListener('resize', applyTextScale);
void start();
