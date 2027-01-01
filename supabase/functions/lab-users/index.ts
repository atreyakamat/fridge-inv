// Creates, updates and deletes sign-ins. Only this function uses the secret key,
// which Supabase injects on the server; it is never shipped in the app.
//
// Signed-in administrators can create, update and delete users. Without a session
// the only allowed action is "bootstrap", which creates the first administrator
// and is refused by the database once one exists.
import { withSupabase } from "npm:@supabase/server@1.10.0";

const EMAIL_DOMAIN = "users.labvault.invalid"; // must match frontend/src/api/supabase.ts

type Fail = { status: number; detail: string };
const fail = (status: number, detail: string): Fail => ({ status, detail });

export default {
  fetch: withSupabase({ auth: ["user", "publishable"] }, async (req, ctx) => {
    if (req.method !== "POST") return Response.json({ detail: "Method not allowed" }, { status: 405 });
    const admin = ctx.supabaseAdmin;
    const actor = ctx.authMode === "user" ? ctx.userClaims!.id : null;

    // deno-lint-ignore no-explicit-any
    const rpc = async (action: string, userId: number | null, authId: string | null, data: any) => {
      const { data: result, error } = await admin.rpc("lv_admin", {
        p_action: action, p_actor: actor, p_user_id: userId, p_auth_id: authId, b: data,
      });
      if (error) {
        const status = /^PT(\d{3})$/.exec(error.code ?? "")?.[1];
        if (!status) console.error(action, error);
        throw fail(status ? Number(status) : 500, status ? error.message : "Something went wrong. Please try again.");
      }
      return result;
    };

    const checkPassword = (p: unknown): string => {
      if (typeof p !== "string" || p.length < 8 || p.length > 72) throw fail(422, "password: use 8 to 72 characters");
      return p;
    };

    try {
      const { action, userId = null, data = {} } = await req.json().catch(() => ({}));
      const { password, ...profile } = data;
      if (action !== "bootstrap" && !actor) throw fail(401, "Could not validate credentials");

      if (action === "bootstrap" || action === "create") {
        const secret = checkPassword(password);
        const { username } = await rpc(`check_${action}`, null, null, profile);
        const email = `${username}@${EMAIL_DOMAIN}`;
        const created = await admin.auth.admin.createUser({ email, password: secret, email_confirm: true });
        if (created.error) throw fail(400, `Could not create the sign-in: ${created.error.message}`);
        try {
          return Response.json(await rpc(action, null, created.data.user.id, profile), { status: 201 });
        } catch (e) {
          await admin.auth.admin.deleteUser(created.data.user.id);
          throw e;
        }
      }

      if (action === "update") {
        const secret = password === undefined || password === "" ? null : checkPassword(password);
        const { auth_id } = await rpc("check_update", userId, null, profile);
        if (secret) {
          const updated = await admin.auth.admin.updateUserById(auth_id, { password: secret });
          if (updated.error) throw fail(400, `Could not set the password: ${updated.error.message}`);
        }
        return Response.json(await rpc("update", userId, null, { ...profile, password_reset: !!secret }));
      }

      if (action === "delete") {
        const result = await rpc("delete", userId, null, {});
        if (result.auth_id) {
          const removed = await admin.auth.admin.deleteUser(result.auth_id);
          if (removed.error) console.error("sign-in not removed", removed.error);
        }
        return Response.json({ deleted: true });
      }

      throw fail(404, "Not found");
    } catch (e) {
      const known = e as Partial<Fail>;
      if (known.status) return Response.json({ detail: known.detail }, { status: known.status });
      console.error(e);
      return Response.json({ detail: "Something went wrong. Please try again." }, { status: 500 });
    }
  }),
};
