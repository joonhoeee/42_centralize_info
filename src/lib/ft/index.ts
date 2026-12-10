import { createFtClient, FtError, type FtClient } from "./client";

// Kept on globalThis so a hot reload in development does not forget the token and the request pacing.
const holder = globalThis as unknown as { __ftClient?: FtClient };

function real(): FtClient {
  let client = holder.__ftClient;
  if (!client) {
    const uid = process.env.FT_UID;
    const secret = process.env.FT_SECRET;
    if (!uid || !secret) throw new FtError("secret", 0);
    client = holder.__ftClient = createFtClient({ uid, secret });
  }
  return client;
}

/** The one shared 42 client. Built on first use so a missing .env gives a clear error, not a crash at start-up. */
export const ft: FtClient = {
  get: async (path, params) => real().get(path, params),
  getAll: async (path, params) => real().getAll(path, params),
  photo: async (url) => real().photo(url),
  asUser: (accessToken) => real().asUser(accessToken),
};
