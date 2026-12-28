// The way into AI logging, first in the + menu and in the log sheet of a meal (owner, 26 December 2026: "I'm not able to find
// the main feature of this app, logging through AI").

const I = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const PEN = I('<path d="m4.5 19.5 1-4.2L16.1 4.7a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.7 18.5Z"/><path d="m14 6.8 3.2 3.2"/>');
export const CAMERA = I('<path d="M4 8h3l2-2.5h6L17 8h3v11H4Z"/><circle cx="12" cy="13" r="3.5"/>');
/**
 * "What did you eat?": the person types or says the meal (the keyboard's own mic), or snaps it, and the AI fills it in. Drawn
 * only while AI logging is on for the phone (a tester code until the paid tier): without it, nothing about AI shows.
 */
export const aiFirst = (describe = 'qdescribe', snap = 'qsnap') =>
  `<div class="qai"><button class="qask" data-act="${describe}"><span class="qi">${PEN}</span><span><b>What did you eat?</b><small>Type it or say it</small></span></button><button class="card qcam" data-act="${snap}">${CAMERA}<b>Photo</b><span class="sr"> of your meal</span></button></div>`;
/** The same for a workout, on Train. Quieter: there the way to go is Start. */
export const tellFirst = () =>
  `<div class="card tellc"><button class="qask tell" data-act="tellopen"><span class="qi">${PEN}</span><span><b>Already trained?</b><small>Tell it what you did, in your own words</small></span></button></div>`;
