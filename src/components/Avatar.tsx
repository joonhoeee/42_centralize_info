/* eslint-disable @next/next/no-img-element */

import { tileHue } from "@/lib/view";

/** A round profile picture, or the first letters of the login on a coloured tile when there is no photo. */
export function Avatar({ photo, login, size }: { photo: string | null; login: string; size: number }) {
  const style = { width: size, height: size };
  if (!photo) {
    return (
      <span className="avatar initials" style={{ ...style, fontSize: size * 0.36, background: `hsl(${tileHue(login)} 45% 42%)` }} aria-hidden>
        {login.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return <img className="avatar" src={photo} alt="" style={style} />;
}
