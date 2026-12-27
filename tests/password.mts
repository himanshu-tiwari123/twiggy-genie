import assert from "node:assert/strict";
import { createServerClient } from "@supabase/ssr";
import { passwordAuth } from "../src/lib/supabase/password.ts";

// Real Supabase SDK and cookies, simulated HTTP responses. No outgoing email.
const cookies = new Map<string,string>();
const callback = "http://localhost:3000/auth/callback";
const form = new FormData();
form.set("email", "demo@example.com");
form.set("mode", "signup");
form.set("password", "short");
const user = { id: crypto.randomUUID(), email: form.get("email") };
let calls = 0;
function client() {
  return createServerClient("https://example.supabase.co", "test", {
    cookies: {
      getAll: () => Array.from(cookies, ([name,value]) => ({ name, value })),
      setAll: entries => entries.forEach(({name,value}) => value ? cookies.set(name,value) : cookies.delete(name)),
    },
    global: {
      fetch: async (url, init) => {
        calls++;
        const request = new URL(String(url));
        const body = JSON.parse(String(init?.body || "{}"));
        if (request.pathname.endsWith("/signup")) {
          assert.equal(request.searchParams.get("redirect_to"), callback);
          assert(body.code_challenge);
          return Response.json(user);
        }
        if (request.pathname.endsWith("/logout")) return new Response(null,{status:204});
        assert(request.pathname.endsWith("/token"));
        if (body.password === "wrong") return Response.json(
          { message: "Invalid login credentials" }, {status:400}
        );
        if (body.auth_code) assert(body.code_verifier);
        return Response.json({ user, access_token:"demo", refresh_token:"refresh", expires_in:3600, token_type:"bearer" });
      },
    },
  }).auth;
}

assert.match(await passwordAuth(client(),form,callback) ?? "", /8 characters/);
assert.equal(calls, 0);
form.set("password","demo-password");
assert.match(await passwordAuth(client(),form,callback) ?? "", /inbox/);
assert(cookies.size > 0);
// A second browser has no cookie from the signup request.
const original = new Map(cookies);
cookies.clear();
const otherBrowser = await client().exchangeCodeForSession("confirmation");
assert.equal(otherBrowser.error?.code, "pkce_code_verifier_not_found");
assert.equal(otherBrowser.data.session, null);
for (const [key, value] of original) cookies.set(key, value);
const session = await client().exchangeCodeForSession("confirmation");
assert.equal(session.data.user?.id, user.id);
assert.equal((await client().signOut({scope:"local"})).error,null);
assert.equal(cookies.size,0);
form.set("mode","login");
form.set("password","wrong");
assert.match(await passwordAuth(client(),form,callback) ?? "",/Could not sign in/);
assert.equal(cookies.size,0);
form.set("password","demo-password");
assert.equal(await passwordAuth(client(),form,callback), null);
assert(cookies.size > 0);
console.log("Passed: validation, signup, confirmation, sign-out, wrong password and login");
