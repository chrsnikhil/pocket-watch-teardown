"use client";

import { browserClient } from "@/lib/supabase/browser";
import { lastTeam } from "./lastTeam";

/** Leaves with a full page load, so nothing from this account stays in memory on a shared computer. */
const leave = async (to: string) => {
  await browserClient().auth.signOut({ scope: "local" });
  location.assign(to);
};

export const SignOut = ({ className }: { className?: string }) => (
  <button
    type="button"
    className={className}
    onClick={() => {
      lastTeam.forget();
      leave("/");
    }}
  >
    Sign out
  </button>
);

/** For a student whose sign-in an organiser has reset. The device keeps the team code, so only the name and a new password are left to do. */
export const OpenAgain = () => (
  <button type="button" className="button" data-kind="primary" onClick={() => leave("/sign-in")}>
    Open my team again
  </button>
);
