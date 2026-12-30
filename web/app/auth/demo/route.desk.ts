import { goTo } from "@/lib/goTo";
import { serverClient } from "@/lib/supabase/server";
import { demo } from "@/modules/session/demo";

const NOT_HERE = { status: 404 };

export async function POST(request: Request) {
  const preview = demo();
  if (!preview) return new Response(null, NOT_HERE);
  const who = String((await request.formData()).get("who"));
  if (!["admin", "mentor", "judge"].includes(who)) return new Response(null, NOT_HERE);
  const client = await serverClient();
  const { error } = await client.auth.signInWithPassword({
    email: `${who}.demo@example.com`,
    password: preview.password,
  });
  return goTo(error ? "/sign-in" : "/");
}
