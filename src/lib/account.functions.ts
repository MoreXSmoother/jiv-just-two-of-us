import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type AuthMethodReference = { method?: string; timestamp?: number };

type ClaimsWithAmr = {
  amr?: AuthMethodReference[];
};

function assertRecentlyVerified(claims: unknown) {
  const amr = (claims as ClaimsWithAmr | null)?.amr ?? [];
  const latestInteractive = amr
    .filter((item) => item.method && item.method !== "refresh_token")
    .reduce((latest, item) => Math.max(latest, Number(item.timestamp ?? 0)), 0);

  if (!latestInteractive) {
    throw new Error("Please verify your identity again before continuing.");
  }

  const ageMs = Date.now() - latestInteractive * 1000;
  if (ageMs > 5 * 60 * 1000) {
    throw new Error("Verification expired. Verify again to continue.");
  }
}

/** Unlinks only the signed-in user after a fresh password/email verification. */
export const unlinkMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertRecentlyVerified(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("unlink_pair_admin", {
      _user_id: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Permanently deletes the signed-in user's own account after fresh verification. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    assertRecentlyVerified(context.claims);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    await supabaseAdmin.from("notes").delete().eq("author_id", userId);
    await supabaseAdmin.from("memories").delete().eq("author_id", userId);
    await supabaseAdmin.from("moods").delete().eq("user_id", userId);
    await supabaseAdmin.from("fun_answers").delete().eq("user_id", userId);
    await supabaseAdmin.from("notifications").delete().eq("recipient_id", userId);
    await supabaseAdmin.from("profiles").delete().eq("id", userId);

    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
