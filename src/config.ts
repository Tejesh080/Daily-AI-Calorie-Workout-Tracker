// Where the app's own server lives. Both values are public by design: the key only identifies the project,
// and every table and function behind it checks who is asking. Secrets never go here.
export const SUPABASE_URL = 'https://yqgvnqeexiytedrwjkzw.supabase.co';
export const SUPABASE_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlxZ3ZucWVleGl5dGVkcndqa3p3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1Mzc1MDUsImV4cCI6MjExMTExMzUwNX0.kOKDT-U0rGHfhUyn7-50ROAlxT6qVTjk0_mN1sUlEYE';
export const AI_FN = `${SUPABASE_URL}/functions/v1/ai-food`;
/**
 * The Google Cloud "Web application" OAuth client id, used for Google sign-in on Android (Credential Manager) and by
 * Supabase. Public by design, like the key above; the client secret lives only in Supabase. Empty until the owner
 * has set Google sign-in up: the Back up and sync card stays hidden until then. Set up on 26 December 2026.
 */
export const GOOGLE_WEB_CLIENT_ID = '144903721223-no7nit0t5qb6spdbomrtdu4hg809526p.apps.googleusercontent.com';
