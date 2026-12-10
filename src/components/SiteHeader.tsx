import Link from "next/link";
import { signOut } from "@/auth";
import { BackgroundPicker } from "./BackgroundPicker";
import { SiteNav } from "./SiteNav";
import { SearchBox } from "./SearchBox";

/** The top of every signed-in page: the site's name, its pages, student search, and who is signed in. */
export function SiteHeader({ login }: { login: string }) {
  return (
    <header className="site-head">
      <Link href="/" className="site-name">
        42KL
      </Link>
      <SiteNav />
      <SearchBox />
      <div className="site-user">
        <BackgroundPicker />
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/signin" });
          }}
        >
          <span>{login}</span>{" "}
          <button className="link" type="submit">
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}
