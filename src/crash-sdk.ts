// The parts of the Sentry client the app uses, in a small file of their own that loads after start-up. Only errors, and
// only those the app hands over (noteError() in src/crash.ts): it listens to nothing on the page by itself, no taps, no
// typing, no addresses, no requests.
import { BrowserClient, captureException, dedupeIntegration, defaultStackParser, getCurrentScope, linkedErrorsIntegration, makeFetchTransport } from '@sentry/browser';
import { cleanReport, type Moment, type Report, type What } from './crash-clean';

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
  /** Sends a report. One the network did not take waits for a connection; one Sentry refused would be refused again. */
  const post = (r: Report) => {
    const env = [{ event_id: r.event_id, sent_at: new Date().toISOString(), sdk: { name: r.sdk.name, version: r.sdk.version } }, [[{ type: 'event' }, r]]] as unknown as Envelope;
    return net.send(env).then(
      (x) => x,
      () => {
        if (now()) keep(r); // unless they said no meanwhile
        return {};
      },
    );
  };
  const later = () => {
    if (!now()) return;
    const all = waiting();
    try {
      localStorage.removeItem(WAITING);
    } catch {
      return; // or the same ones would go again and again
    }
    all.forEach(post);
  };
  globalThis.addEventListener?.('online', later);
  later();
  return {
    flush: (ms) => net.flush(ms),
    send: ([, items]) => {
      const at = now(),
        event = (items as [{ type?: string }, unknown][]).find(([h]) => h?.type === 'event')?.[1],
        report = at && event && left > 0 ? cleanReport(event, at) : null;
      if (!report) return Promise.resolve({});
      left--;
      return post(report);
    },
  };
};

/** At most this many reports wait for a connection, the first ones, and none longer than two weeks. */
const WAIT = 5,
  WAIT_S = 14 * 86400;
/** Where they wait in localStorage (WAITING in src/crash.ts, handed over so that this file asks for nothing of the app's). */
let WAITING = '';
/** What waits, clean as it was built. Nothing when it cannot be read. */
function waiting(): Report[] {
  try {
    const l = JSON.parse(localStorage.getItem(WAITING) ?? '[]') as Report[];
    return l.filter((r) => /^[0-9a-f]{32}$/.test(r?.event_id ?? '') && (r.timestamp ?? 0) > Date.now() / 1000 - WAIT_S);
  } catch {
    return [];
  }
}
function keep(r: Report) {
  try {
    localStorage.setItem(WAITING, JSON.stringify([...waiting(), r].slice(0, WAIT)));
  } catch {
    // no room, or no such store: then it is lost
  }
}

export function initSentry(dsn: string, now: () => Moment | null, store: string) {
  WAITING = store;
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

/** Reports an error. `uncaught`: nothing in the app caught it. `what`: which of the silent faults it is. */
export function report(e: unknown, uncaught: boolean, what?: What) {
  try {
    captureException(readable(e), { ...(uncaught && { mechanism: { type: 'onerror', handled: false } }), ...(what && { captureContext: { tags: { what } } }) });
  } catch {
    // reporting must never break the app
  }
}
