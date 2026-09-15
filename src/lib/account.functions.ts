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

type StorageClient = ReturnType<
  typeof import("@supabase/supabase-js").createClient
>["storage"];

async function removeFolderObjects(storage: StorageClient, bucket: string, folder: string) {
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    const { data, error } = await storage
      .from(bucket)
      .list(folder, { limit: pageSize, offset });
    if (error) throw error;

    const paths = (data ?? [])
      .filter((item) => !!item.id && !!item.name)
      .map((item) => `${folder}/${item.name}`);

    if (paths.length) {
      const { error: removeError } = await storage.from(bucket).remove(paths);
      if (removeError) throw removeError;
    }

    if (!data || data.length < pageSize) break;
    offset += pageSize;
  }
}

async function removeExactObjects(storage: StorageClient, bucket: string, paths: string[]) {
  const cleanPaths = paths.filter(Boolean);
  const chunkSize = 1000;
  for (let index = 0; index < cleanPaths.length; index += chunkSize) {
    const chunk = cleanPaths.slice(index, index + chunkSize);
    const { error } = await storage.from(bucket).remove(chunk);
    if (error) throw error;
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

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("pair_id")
      .eq("id", userId)
      .maybeSingle();
    if (profileError) throw profileError;

    const { data: memories, error: memoriesError } = await supabaseAdmin
      .from("memories")
      .select("photo_path")
      .eq("author_id", userId);
    if (memoriesError) throw memoriesError;

    // Remove user-owned Storage objects before deleting database/auth records.
    await removeFolderObjects(supabaseAdmin.storage, "avatars", userId);
    if (profile?.pair_id) {
      await removeFolderObjects(supabaseAdmin.storage, "chat-media", `${profile.pair_id}/${userId}`);
    }
    await removeExactObjects(
      supabaseAdmin.storage,
      "memories",
      (memories ?? []).map((memory) => memory.photo_path).filter((path): path is string => !!path),
    );

    const deletions = [
      supabaseAdmin.from("notes").delete().eq("author_id", userId),
      supabaseAdmin.from("memories").delete().eq("author_id", userId),
      supabaseAdmin.from("moods").delete().eq("user_id", userId),
      supabaseAdmin.from("fun_answers").delete().eq("user_id", userId),
      supabaseAdmin.from("notifications").delete().eq("recipient_id", userId),
      supabaseAdmin.from("profiles").delete().eq("id", userId),
    ];

    const results = await Promise.all(deletions);
    const failed = results.find((result) => result.error);
    if (failed?.error) throw failed.error;

    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
