import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Permanently deletes the signed-in user's own account. Never touches the partner. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const userId = context.userId;

    // Personal content authored by this user. Shared couple rows cascade from auth.users.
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
