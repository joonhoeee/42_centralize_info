import { createFtClient, FtError, type FtClient } from "./client";

let client: FtClient | null = null;

function real(): FtClient {
  if (!client) {
    const uid = process.env.FT_UID;
    const secret = process.env.FT_SECRET;
    if (!uid || !secret) throw new FtError("secret", 0);
    client = createFtClient({ uid, secret });
  }
  return client;
}

/** The one shared 42 client. Built on first use so a missing .env gives a clear error, not a crash at start-up. */
export const ft: FtClient = {
  get: async (path, params) => real().get(path, params),
  getAll: async (path, params) => real().getAll(path, params),
  asUser: (accessToken) => real().asUser(accessToken),
};
