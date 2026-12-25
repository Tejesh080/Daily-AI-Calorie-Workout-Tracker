// The parts of the Sentry client the app uses, in a small file of their own that loads after start-up. Only errors, and
// only those the app hands over (noteError() in src/crash.ts): it listens to nothing on the page by itself, no taps, no
// typing, no addresses, no requests.
import { BrowserClient, captureException, dedupeIntegration, defaultStackParser, getCurrentScope, linkedErrorsIntegration, makeFetchTransport } from '@sentry/browser';
import { cleanReport, type Moment } from './crash-clean';

/** What the client would gather by itself: nothing. */
const NONE = { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, graphQL: { document: false, variables: false }, genAI: { inputs: false, outputs: false }, mcp: { inputs: false, outputs: false }, databaseQueryData: false, queues: false, stackFrameVariables: false, frameContextLines: 0 };

type Options = Parameters<typeof makeFetchTransport>[0];
type Transport = ReturnType<typeof makeFetchTransport>;
type Envelope = Parameters<Transport['send']>[0];

/** At most this many reports in one run of the app: a fault in a loop is one fault. */
const MOST = 20;
/**
 * The one way out to the network. Of whatever the client wants to send only an error goes on, and only as the report that
 * src/crash-clean.ts builds of it: the client asks nobody before it sends an error of its own. `now` says what the app
 * knows of the moment, or null while nothing may be sent.
 */
const gate = (now: () => Moment | null) => (o: Options): Transport => {
  const net = makeFetchTransport({ ...o, headers: undefined, fetchOptions: { credentials: 'omit', referrerPolicy: 'no-referrer' } });
  let left = MOST;
  return {
    flush: (ms) => net.flush(ms),
    send: ([, items]) => {
      const at = now(),
        event = (items as [{ type?: string }, unknown][]).find(([h]) => h?.type === 'event')?.[1],
        report = at && event && left > 0 ? cleanReport(event, at) : null;
      if (!report) return Promise.resolve({});
      left--;
      const { event_id, sdk } = report;
      return net.send([{ event_id, sent_at: new Date().toISOString(), sdk: { name: sdk.name, version: sdk.version } }, [[{ type: 'event' }, report]]] as unknown as Envelope);
    },
  };
};

export function initSentry(dsn: string, now: () => Moment | null) {
  const client = new BrowserClient({
    dsn,
    dataCollection: NONE,
    sendClientReports: false,
    maxBreadcrumbs: 0,
    transport: gate(now),
    stackParser: defaultStackParser,
    integrations: [linkedErrorsIntegration(), dedupeIntegration()],
  });
  getCurrentScope().setClient(client);
  client.init();
}

/**
 * What the client can take without a fault: the error, or a stand-in for one that cannot be read or is none. One that
 * throws while its words are read would throw into the app and leave the client counting for good, and of a thing that is
 * no error the client gathers all it holds.
 */
function readable(e: unknown): Error {
  try {
    if (e instanceof Error || /^\[object (Error|DOMException)\]$/.test(Object.prototype.toString.call(e))) {
      const { name, message, stack } = e as Error;
      return `${name}${message}${stack}` ? (e as Error) : new Error('');
    }
    return new Error(typeof e === 'string' ? e : `thrown ${typeof e}`);
  } catch {
    return new Error('unreadable');
  }
}

/** Reports an error. `uncaught`: nothing in the app caught it. */
export function report(e: unknown, uncaught: boolean) {
  try {
    captureException(readable(e), uncaught ? { mechanism: { type: 'onerror', handled: false } } : undefined);
  } catch {
    // reporting must never break the app
  }
}
