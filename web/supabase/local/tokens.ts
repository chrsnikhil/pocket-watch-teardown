import { createPublicKey, generateKeyPairSync, randomUUID, sign, verify } from "node:crypto";

/** What a signed-in person's token says about them, in the shape that Supabase uses. */
export interface Token {
  sub: string;
  session_id: string;
  email: string;
  role: "authenticated";
  aud: "authenticated";
  exp: number;
}

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const kid = randomUUID();
const how = { dsaEncoding: "ieee-p1363" } as const;

/** The public half of the key, published so that the sites can check a token without asking. */
export const publicKeys = {
  keys: [
    {
      ...createPublicKey(privateKey).export({ format: "jwk" }),
      kid,
      alg: "ES256",
      use: "sig",
      key_ops: ["verify"],
    },
  ],
};
export function makeToken(claims: Token): string {
  const text = `${encode({ alg: "ES256", typ: "JWT", kid })}.${encode(claims)}`;
  return `${text}.${sign("sha256", Buffer.from(text), { key: privateKey, ...how }).toString("base64url")}`;
}
/** The claims of a token that this program signed and that has not run out, or null. */
export function readToken(token: string): Token | null {
  const [head, body, signature] = token.split(".");
  if (!signature) return null;
  const good = verify(
    "sha256",
    Buffer.from(`${head}.${body}`),
    { key: publicKey, ...how },
    Buffer.from(signature, "base64url"),
  );
  const claims = good ? (JSON.parse(Buffer.from(body, "base64url").toString()) as Token) : null;
  return claims && claims.exp * 1000 > Date.now() ? claims : null;
}
