import { redirect } from "next/navigation";
import DashboardShell from "@/app/components/DashboardShell";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;

  if (!claims?.sub) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("entry_count, chat_unlocked")
    .eq("id", claims.sub)
    .single();

  const entryCount = profile?.entry_count ?? 0;
  const chatUnlocked = profile?.chat_unlocked ?? false;

  async function signOut() {
    "use server";
    const sb = await createClient();
    await sb.auth.signOut();
    redirect("/login");
  }

  return <DashboardShell email={claims.email ?? "Account"} entryCount={entryCount} chatUnlocked={chatUnlocked} signOut={signOut}>{children}</DashboardShell>;
}
