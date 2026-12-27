import { type Answer, NOT_FOUND, read, type Service } from "./answer";
import type { Database } from "./database";
import { makeToken, publicKeys } from "./tokens";

const HOUR = 3600;

/** Signing in with a password, staying signed in, and signing out. Accounts are made by the database's own functions. */
export const auth: Service = async (asked, db) => {
  switch (asked.path.join("/")) {
    case ".well-known/jwks.json":
      return { status: 200, body: publicKeys };
    case "token":
      return asked.query.get("grant_type") === "password"
        ? enter(read(asked), db)
        : stay(read(asked), db);
    case "logout":
      return { status: 204 };
    default:
      return NOT_FOUND;
  }
};

const refused = (error_code: string, msg: string): Answer => ({
  status: 400,
  body: { error_code, msg },
});

async function enter({ email, password }: { email: string; password: string }, db: Database) {
  const [user] = await db.owner(
    "select id, email from auth.users where email = lower($1) and encrypted_password = extensions.crypt($2, encrypted_password)",
    [email, password],
  );
  if (!user) return refused("invalid_credentials", "Invalid login credentials");
  const [session] = await db.owner("insert into auth.sessions (user_id) values ($1) returning id", [
    user.id,
  ]);
  return signedIn(user, session.id as string);
}
/** The number of the session is the key that renews it. A new invitation removes the session, and that signs the person out. */
async function stay({ refresh_token }: { refresh_token: string }, db: Database) {
  const [user] = await db.owner(
    "select u.id, u.email from auth.sessions s join auth.users u on u.id = s.user_id where s.id::text = $1",
    [refresh_token],
  );
  return user
    ? signedIn(user, refresh_token)
    : refused("refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
}
function signedIn(user: Record<string, unknown>, session: string): Answer {
  const exp = Math.floor(Date.now() / 1000) + HOUR;
  const email = user.email as string;
  const both = { role: "authenticated", aud: "authenticated" } as const;
  return {
    status: 200,
    body: {
      access_token: makeToken({
        sub: user.id as string,
        session_id: session,
        email,
        exp,
        ...both,
      }),
      token_type: "bearer",
      expires_in: HOUR,
      expires_at: exp,
      refresh_token: session,
      user: { id: user.id, email, app_metadata: {}, user_metadata: {}, ...both },
    },
  };
}
