// The icons of Settings, one for each line, drawn for this app (owner, 27 December 2026: "it looks very bland with a lot of text and
// hard to identify what is what"). Each is a thing and not a sign: who you are, a target that was hit, water beside a footprint,
// a dumbbell over a bowl. Flat, in the data colours, with details in ink or cut out in the card's colour (.setic in src/styles.css).

const I = (body: string) => `<svg class="setic" viewBox="0 0 36 36" aria-hidden="true">${body}</svg>`;

export const SET_ICON: Record<string, string> = {
  profile: I('<circle class="fat" cx="18" cy="11" r="7"/><path class="fat" d="M4.8 30.2c0-6.7 5.6-10.7 13.2-10.7s13.2 4 13.2 10.7c0 1.2-1 2.1-2.2 2.1H7a2.2 2.2 0 0 1-2.2-2.1Z"/><path class="cut" d="m13.7 20.2 4.3 4.6 4.3-4.6"/>'),
  targets: I('<circle class="eat" cx="16" cy="20" r="12.5"/><circle class="card" cx="16" cy="20" r="8.3"/><circle class="eat" cx="16" cy="20" r="4.3"/><path class="line" d="M16 20 27.5 8.5"/><path class="ink" d="M25.4 5.6v5h5l3.3-3.4c.4-.4.2-1-.4-1.1l-2.7-.7-.7-2.7c-.1-.5-.8-.7-1.1-.4Z"/>'),
  goals: I('<path class="wat" d="M11.7 5.3c.4-.5 1.2-.5 1.6 0 4.3 5 8 9.5 8 14.3a8.8 8.8 0 0 1-17.6 0c0-4.8 3.7-9.3 8-14.3Z"/><path class="cut" d="M8.2 20.3a4.4 4.4 0 0 0 3.3 3.9"/><path class="pro" d="M28.3 9.8c3 0 5 2.7 5 6.3 0 2.5-.8 4-1 6h-7.2c-.2-2-1.3-3.7-1.3-6.2 0-3.5 1.7-6.1 4.5-6.1Z"/><path class="pro" d="M25.4 24.7h6.7c0 3.4-1.1 5.8-3.3 5.8s-3.4-2.4-3.4-5.8Z"/>'),
  habits: I('<path class="carb" d="M3.7 19.5c0-.800.6-1.4 1.4-1.4h25.8c.8 0 1.400.6 1.4 1.4a13.5 13.5 0 0 1-8 11.7c-.1 1.2-1 2-2.1 2h-8.4c-1.1 0-2-.8-2.1-2a13.5 13.5 0 0 1-8-11.7Z"/><path class="line" d="M11 9.8h14"/><rect class="ink" x="8.2" y="3.8" width="4.3" height="12" rx="1.7"/><rect class="ink" x="23.5" y="3.8" width="4.3" height="12" rx="1.7"/><rect class="ink" x="4.7" y="6.5" width="3.3" height="6.6" rx="1.3"/><rect class="ink" x="28" y="6.5" width="3.3" height="6.6" rx="1.3"/>'),
  account: I('<path class="wat" d="M10.8 30a8 8 0 0 1-1.5-15.9 9.9 9.9 0 0 1 18.8-1A8.5 8.5 0 0 1 26.3 30Z"/><path class="cut" d="M18.3 25.7v-9M14.5 20l3.8-3.8 3.8 3.8"/>'),
  health: I('<path class="ink" d="M12.6 3.800h10.800l1.300 6.200H11.300ZM11.300 26h13.400l-1.300 6.200H12.600Z"/><rect class="pro" x="7.500" y="8.300" width="21" height="19.400" rx="5.600"/><path class="cut" d="M11.500 18.600h3.200l2-4.600 2.900 8 2-3.400h2.900"/>'),
  app: I('<path class="carb" d="M18 4.5a9.5 9.5 0 0 1 9.5 9.5v5.2l2.8 4.6c.7 1.1-.1 2.6-1.4 2.6H7.1c-1.3 0-2.1-1.5-1.4-2.6l2.8-4.6V14A9.5 9.5 0 0 1 18 4.5Z"/><path class="ink" d="M13.9 28.6h8.2a4.1 4.1 0 0 1-8.2 0Z"/><circle class="card" cx="26.7" cy="8.7" r="6.2"/><circle class="eat" cx="26.7" cy="8.7" r="4.3"/>'),
  data: I('<rect class="fat" x="3.8" y="5.5" width="28.4" height="8.2" rx="2.6"/><path class="fat" d="M6 16h24v12.2a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z"/><path class="cut" d="M18 18.5v8.3M14.4 23.3l3.6 3.6 3.6-3.6"/>'),
  about: I('<circle class="fib" cx="18" cy="18" r="13.5"/><path class="cut" d="M18 17.2v7.6"/><circle class="card" cx="18" cy="11.9" r="1.9"/>'),
};
