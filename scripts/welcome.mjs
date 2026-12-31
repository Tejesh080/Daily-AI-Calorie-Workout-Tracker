// The first questions, filled in the same way by every script that needs an account past them (scripts/android-check.mjs,
// signin-check.mjs, iphone-check/). One question to a screen: `data-step` of the form says which is on show (0 is the start
// page), and only its own button goes on. A choice never goes on by itself.
export const ANSWERS = { sex: 'm', age: 29, height: 176, start: 98, goal: 86, activity: 1.55, diet: 'veg', move: 'gym' };

const FORM = 'form[data-form=welcome]';
/** How each question is answered, by its number. 9 is the daily target, which only has to be started. */
const ANSWER = [
  null,
  (p, a) => p.click(`[data-act=psex][data-k=${a.sex}]`),
  (p, a) => p.fill(`${FORM} input[name=age]`, String(a.age)),
  (p, a) => p.fill(`${FORM} input[name=height]`, String(a.height)),
  (p, a) => p.fill(`${FORM} input[name=start]`, String(a.start)),
  (p, a) => p.fill(`${FORM} input[name=goal]`, String(a.goal)),
  (p, a) => p.click(`[data-act=pactivity][data-k="${a.activity}"]`),
  (p, a) => p.click(`[data-act=pdiet][data-k=${a.diet}]`),
  (p, a) => p.click(`[data-act=pmove][data-k=${a.move}]`),
];
/** Waits for question `k` to be the one on show. */
export const question = (p, k) => p.waitForSelector(`${FORM}[data-step="${k}"]`, { timeout: 15000 });

/**
 * Answers the questions from the first to the daily target and presses Start. `see(k)` is run when question k is on show,
 * before it is answered: for a picture, or to look at something there.
 */
export async function answerQuestions(p, answers = {}, see = async () => {}) {
  const a = { ...ANSWERS, ...answers };
  for (let k = 1; k <= 9; k++) {
    await question(p, k);
    await see(k);
    if (k === 9) break;
    await ANSWER[k](p, a);
    await p.waitForTimeout(450); // no faster than a person: a second tap on the same spot within 0.4 s is dropped, or a double tap on Continue would skip a question
    await p.click(`${FORM} [data-act=wstep][data-k="${k + 1}"]:visible`);
  }
  await p.getByRole('button', { name: 'Start', exact: true }).click();
}
