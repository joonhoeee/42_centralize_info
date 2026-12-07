// Runs before every page and data request. Reading the session here is what lets
// a refreshed 42 token be saved back into the cookie.
import { auth } from "@/auth";

export default auth(() => {});

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
