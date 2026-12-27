export { guard as proxy } from "@/lib/supabase/guard";
/** Every page of the organisers' site except the two doors into it. */
export const config = { matcher: ["/((?!_next/|sign-in$|invite$|auth/|icon).*)"] };
