# Instructions for GitHub Copilot (code review and chat)

Cals and Reps is a fat-loss tracker for Indian users: food logging with micronutrients, a strength program, weight trend and a grocery list. It ships as an Android app (Capacitor) and a website from the same Vite build. Read `AGENTS.md` for the rules, and the file of `docs/rules/` it names for the part that changed; the ones that matter most in review:

## Correctness and safety
- Views are HTML template strings. Every user or database string put into HTML must go through `esc()`. Flag any `${...}` of user data without it.
- Old saves must keep loading: any change to the `State` shape in `src/state.ts` needs a `migrate()` path and a test.
- Never set `server.hostname` or `server.url` in `capacitor.config.ts`; users would lose their on-device data.
- Never change `appId` in `capacitor.config.ts`.
- Calorie targets never go below 1500 kcal (men) or 1200 kcal (women), including custom targets.
- No secrets in the app: no API keys, keystores or `.env` files. AI and billing keys live in Supabase or GitHub secrets.
- Supabase tables need row level security; functions that touch user data must check the caller.

## Style
- Vanilla TypeScript, no UI framework. Clicks go through `data-act` delegation with `act({...})`, forms through `forms({...})`.
- Styling uses the tokens in `src/styles.css` (`--ink`, `--pro`, `--eaten`, `--carb`, `--fat`, ...). Flag hard-coded colours in views where a token exists, and any shadow, glass or blur on cards.
- Every behaviour change comes with a Vitest test in `tests/`.
- User-facing copy: plain English, sentence case, no em dashes, no medical claims.
- Touch targets at least 44 px; respect `prefers-reduced-motion`.

## Review focus
Prefer comments on bugs, data loss, security, accessibility and missing tests over style nits.
