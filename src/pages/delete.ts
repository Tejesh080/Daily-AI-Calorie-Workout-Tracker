// What delete-account.html loads: the app's own type and styles, then the page (deleteaccount.ts).
import '../rooms.css';
import '../styles.css';
import { applyTextScale } from '../textscale';
import { start } from './deleteaccount';

applyTextScale();
addEventListener('resize', applyTextScale);
void start();
