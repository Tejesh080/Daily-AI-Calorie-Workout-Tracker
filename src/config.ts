// Where the app's own server lives. Both values are public by design: the key only identifies the project,
// and every table and function behind it checks who is asking. Secrets never go here.
export const SUPABASE_URL = 'https://yqgvnqeexiytedrwjkzw.supabase.co';
export const SUPABASE_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlxZ3ZucWVleGl5dGVkcndqa3p3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1Mzc1MDUsImV4cCI6MjExMTExMzUwNX0.kOKDT-U0rGHfhUyn7-50ROAlxT6qVTjk0_mN1sUlEYE';
export const AI_FN = `${SUPABASE_URL}/functions/v1/ai-food`;
/** The website, where Google brings people back to. */
export const SITE = 'https://calsandreps.vercel.app/';
/**
 * The Google Cloud "Web application" OAuth client id, used for Google sign-in on Android (Credential Manager) and by
 * Supabase. Public by design, like the key above; the client secret lives only in Supabase. Empty until the owner
 * has set Google sign-in up: the Back up and sync card stays hidden until then. Set up on 26 December 2026.
 */
export const GOOGLE_WEB_CLIENT_ID = '144903721223-no7nit0t5qb6spdbomrtdu4hg809526p.apps.googleusercontent.com';
/**
 * Whether the website goes straight to Google (src/sync/google.ts). It needs https://calsandreps.vercel.app/ among the
 * "Authorized redirect URIs" of the web client in Google Cloud: without it Google shows an error page in place of the
 * accounts. The owner put it there on 27 December 2026. False sends the way through the sign-in server again.
 */
const DIRECT_IS_SET_UP = true;
const TRY = import.meta.env?.VITE_GOOGLE_DIRECT as string | undefined; // '1' or '0', for a try-out on a test machine
export const GOOGLE_DIRECT = TRY ? TRY === '1' : DIRECT_IS_SET_UP;
/**
 * "Tell it your workout" on Train (src/views/tell.ts). Built on 28 December 2026 and off until the owner has said yes to its cost and to sending
 * workout words to the AI service. Before it is switched on: docs/superpowers/specs/2026-12-28-tell-your-workout-design.md, "To switch it on".
 */
const TELL_IS_ON = false;
const TRY_TELL = import.meta.env?.VITE_TELL as string | undefined; // '1' to try it in a build of one's own
export const TELL_WORKOUT = TRY_TELL ? TRY_TELL === '1' : TELL_IS_ON;
/** Trades the code Safari left for a sign-in on the iPhone's Home Screen (src/sync/handover.ts). */
export const HANDOVER_FN = `${SUPABASE_URL}/functions/v1/handover`;
