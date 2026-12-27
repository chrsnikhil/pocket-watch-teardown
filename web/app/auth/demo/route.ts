import { goTo } from "@/lib/goTo";
import { serverClient } from "@/lib/supabase/server";
import { demo } from "@/modules/session/demo";
import { addressOf, type FoundTeam } from "@/modules/session/enter";

export async function POST() {
  const preview = demo();
  if (!preview) return new Response(null, { status: 404 });
  const client = await serverClient();
  const { data } = await client.rpc("open_team", { p_code: preview.code });
  const team = data as unknown as FoundTeam | null;
  if (!team) return new Response(null, { status: 404 }); // the made-up team has been removed
  const { error } = await client.auth.signInWithPassword({
    email: addressOf(team.members[0].id),
    password: preview.password,
  });
  return goTo(error ? "/sign-in" : "/me");
}
