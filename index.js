import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    return jsonResponse(401, { error: "Sign in as the principal to create accounts." });
  }

  const projectUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!projectUrl || !anonKey || !serviceRoleKey) {
    console.error("Account service is missing required Supabase secrets.");
    return jsonResponse(500, { error: "The account service is not configured." });
  }

  const callerClient = createClient(projectUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const adminClient = createClient(projectUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: userData, error: userError } = await callerClient.auth.getUser(token);
  if (userError || !userData.user) {
    return jsonResponse(401, { error: "Your session is invalid. Sign in again." });
  }

  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Could not verify account creator role:", profileError.message);
    return jsonResponse(500, { error: "The account service could not verify your role." });
  }
  if (profile?.role !== "principal") {
    return jsonResponse(403, { error: "Only the principal can create school accounts." });
  }

  let input;
  try {
    input = await request.json();
  } catch {
    return jsonResponse(400, { error: "The request body must be valid JSON." });
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return jsonResponse(400, { error: "The request body must be a JSON object." });
  }

  const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const role = input.role;
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return jsonResponse(400, { error: "Use a username with 3–32 letters, numbers, dots, underscores, or hyphens." });
  }
  if (password.length < 12 || password.length > 128) {
    return jsonResponse(400, { error: "Use a temporary password between 12 and 128 characters." });
  }
  if (!["student", "teacher"].includes(role)) {
    return jsonResponse(400, { error: "Choose a student or teacher account." });
  }

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email: `${username}@thinkersacademy.invalid`,
    password,
    email_confirm: true,
    app_metadata: { role },
    user_metadata: { username }
  });
  if (createError) {
    console.error("Creating a school account failed:", createError.message);
    return jsonResponse(400, { error: "Account creation failed. The username may already be in use." });
  }
  if (!created.user) {
    console.error("Account creation returned no user.");
    return jsonResponse(500, { error: "Account creation did not complete." });
  }

  return jsonResponse(201, { username, role });
});
