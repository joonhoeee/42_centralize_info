import type { ErrorKind } from "../types";

const BASE = "https://api.intra.42.fr";
const USER_AGENT = "42kl-dashboard/1.0"; // 42 rejects some default agents with 403
const MIN_GAP_MS = 550; // 42 allows 2 requests per second per app
const RENEW_EARLY_MS = 5 * 60 * 1000;
const PAGE_SIZE = 100; // the largest page 42 allows
const TOO_FAST_TRIES = 3; // how often one request is sent when 42 answers "too fast"
const TOO_FAST_MAX_WAIT_MS = 5000;
const TIMEOUT_MS = 10_000; // give up on a hung request so the queue keeps moving
const HOUR_MS = 3_600_000;
// 42 allows 1200 an hour; stop ourselves before 42 blocks the app. Where several copies of the site run
// (Vercel), each copy counts for itself, so FT_HOURLY_BUDGET sets a smaller share for each.
function defaultHourlyBudget(): number {
  const fromEnv = Number(process.env.FT_HOURLY_BUDGET);
  return Number.isInteger(fromEnv) && fromEnv > 0 ? fromEnv : 1000;
}

export class FtError extends Error {
  constructor(
    public kind: ErrorKind,
    public status: number,
    message?: string,
  ) {
    super(message ?? kind);
    this.name = "FtError";
  }
}

export type FtClient = {
  /** One GET with the app's token. */
  get<T>(path: string, params?: Record<string, string>): Promise<T>;
  /** GET every page of a list. */
  getAll<T>(path: string, params?: Record<string, string>): Promise<T[]>;
  /**
   * A profile picture from 42's image server (cdn.intra.42.fr), which only answers intra's own pages or a request
   * carrying an API token. Sent straight away: it is not an API call, so it skips the API's queue and hourly budget.
   */
  photo(url: string): Promise<Response>;
  /** Calls made as a signed-in person, with their own token. */
  asUser(accessToken: string): {
    post<T>(path: string, form: Record<string, string>): Promise<T>;
    delete(path: string): Promise<void>;
  };
};

type Options = {
  uid: string;
  secret: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Most requests we will send to 42 in any one hour. */
  hourlyBudget?: number;
};

export function createFtClient(opts: Options): FtClient {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  // --- throttle: every request to 42 waits its turn in one queue -----------
  let queue: Promise<unknown> = Promise.resolve();
  let lastStart = -Infinity;
  const budget = opts.hourlyBudget ?? defaultHourlyBudget();
  let recentStarts: number[] = [];
  function send(url: string, init: RequestInit): Promise<Response> {
    const once = async () => {
      const wait = lastStart + MIN_GAP_MS - now();
      if (wait > 0) await sleep(wait);
      recentStarts = recentStarts.filter((t) => now() - t < HOUR_MS);
      if (recentStarts.length >= budget) throw new FtError("ratelimit", 429);
      lastStart = now();
      recentStarts.push(lastStart);
      try {
        return await fetchImpl(url, {
          ...init,
          headers: { "User-Agent": USER_AGENT, ...init.headers },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch {
        throw new FtError("network", 0);
      }
    };
    // Other copies of the site share 42's two-a-second limit but pace only themselves, so 42 sometimes
    // answers "too fast". Wait as long as it says and ask again, holding the queue so this copy slows down.
    // A long wait means the hourly limit: that is not sat through.
    const run = async () => {
      for (let attempt = 1; ; attempt++) {
        const res = await once();
        if (res.status !== 429 || attempt >= TOO_FAST_TRIES) return res;
        const said = Number(res.headers.get("retry-after"));
        const waitMs = Number.isFinite(said) && said > 0 ? said * 1000 : 1000;
        if (waitMs > TOO_FAST_MAX_WAIT_MS) return res;
        await sleep(waitMs);
      }
    };
    const result = queue.then(run, run);
    queue = result.catch(() => undefined);
    return result;
  }

  // --- app token: fetched once, reused until shortly before it expires -----
  let token: { value: string; renewAt: number } | null = null;
  let tokenInFlight: Promise<string> | null = null;
  function appToken(force = false): Promise<string> {
    if (!force && token && now() < token.renewAt) return Promise.resolve(token.value);
    tokenInFlight ??= (async () => {
      try {
        const res = await send(`${BASE}/oauth/token`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "client_credentials",
            client_id: opts.uid,
            client_secret: opts.secret,
          }).toString(),
        });
        if (res.status === 400 || res.status === 401) throw new FtError("secret", res.status);
        if (!res.ok) throw new FtError(res.status === 429 ? "ratelimit" : "upstream", res.status);
        const body = (await res.json()) as { access_token: string; expires_in: number };
        token = { value: body.access_token, renewAt: now() + body.expires_in * 1000 - RENEW_EARLY_MS };
        return token.value;
      } finally {
        tokenInFlight = null;
      }
    })();
    return tokenInFlight;
  }

  function url(path: string, params?: Record<string, string>): string {
    const query = params && Object.keys(params).length ? "?" + new URLSearchParams(params).toString() : "";
    return `${BASE}/v2${path}${query}`;
  }

  function kindFor(status: number): ErrorKind {
    if (status === 404) return "notfound";
    if (status === 429) return "ratelimit";
    return "upstream";
  }

  async function appGet(path: string, params?: Record<string, string>): Promise<Response> {
    let res = await send(url(path, params), { headers: { Authorization: `Bearer ${await appToken()}` } });
    if (res.status === 401) {
      // The token may have been revoked early: get a new one and try once more.
      res = await send(url(path, params), { headers: { Authorization: `Bearer ${await appToken(true)}` } });
    }
    if (!res.ok) throw new FtError(kindFor(res.status), res.status);
    return res;
  }

  async function userCall(accessToken: string, method: string, path: string, form?: Record<string, string>) {
    const res = await send(url(path), {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    if (res.ok) return res;
    if (res.status === 401) throw new FtError("session", 401);
    if (res.status === 400 || res.status === 403 || res.status === 422) {
      const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      throw new FtError("refused", res.status, body.message ?? body.error ?? "42 refused this action.");
    }
    throw new FtError(kindFor(res.status), res.status);
  }

  return {
    async photo(photoUrl: string) {
      try {
        return await fetchImpl(photoUrl, {
          headers: { "User-Agent": USER_AGENT, Authorization: `Bearer ${await appToken()}` },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (err) {
        if (err instanceof FtError) throw err;
        throw new FtError("network", 0);
      }
    },
    async get<T>(path: string, params?: Record<string, string>) {
      return (await (await appGet(path, params)).json()) as T;
    },
    async getAll<T>(path: string, params?: Record<string, string>) {
      const all: T[] = [];
      for (let page = 1; ; page++) {
        const res = await appGet(path, { ...params, "page[size]": String(PAGE_SIZE), "page[number]": String(page) });
        const rows = (await res.json()) as T[];
        all.push(...rows);
        const total = Number(res.headers.get("x-total") ?? NaN);
        if (rows.length < PAGE_SIZE || (Number.isFinite(total) && all.length >= total)) return all;
      }
    },
    asUser(accessToken: string) {
      return {
        async post<T>(path: string, form: Record<string, string>) {
          return (await (await userCall(accessToken, "POST", path, form)).json()) as T;
        },
        async delete(path: string) {
          await userCall(accessToken, "DELETE", path);
        },
      };
    },
  };
}
