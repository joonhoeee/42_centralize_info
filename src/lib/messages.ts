import type { ErrorKind } from "./types";

/** The exact words people see for each kind of problem. */
export function messageFor(kind: ErrorKind, detail?: string): string {
  switch (kind) {
    case "secret":
      return "The 42 app secret has expired or is wrong. Update FT_SECRET in .env and restart.";
    case "notfound":
      return `No student with the login '${detail ?? ""}'`;
    case "ratelimit":
      return "42 is rate-limiting this app. Try again in a minute.";
    case "session":
      return "Your session has expired. Sign in again.";
    case "refused":
      return detail ?? "42 refused this action.";
    case "upstream":
    case "network":
      return "Can't reach 42 right now.";
  }
}
