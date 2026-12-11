(() => {
  const config = window.THINKERS_SUPABASE;
  const createClient = window.supabase && window.supabase.createClient;
  const configured = config
    && /^https:\/\/.+\.supabase\.co$/.test(config.url)
    && config.anonKey
    && !config.anonKey.includes("YOUR_");
  const client = configured && createClient
    ? createClient(config.url, config.anonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
    })
    : null;

  const form = document.querySelector("#principal-login-form");
  const button = form.querySelector('button[type="submit"]');
  const message = document.querySelector("#principal-login-message");
  const setup = document.querySelector("#principal-setup");

  function showMessage(text, kind) {
    message.textContent = text;
    message.dataset.kind = kind || "info";
  }

  async function continueIfPrincipal(user) {
    const { data: profile, error } = await client
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (error || !profile) {
      console.error("Could not verify principal access:", error?.message || "Profile not found");
      await client.auth.signOut();
      showMessage("We could not verify principal access. Please try again or ask the school administrator.", "error");
      button.disabled = false;
      return false;
    }

    if (profile.role !== "principal") {
      await client.auth.signOut();
      showMessage("This account does not have principal access. Use the school portal for student or teacher sign-in.", "error");
      button.disabled = false;
      return false;
    }

    window.location.replace("portal.html");
    return true;
  }

  if (!client) {
    setup.hidden = false;
    setup.textContent = "Principal sign-in is not configured yet. Add the Supabase project URL and public anon key to js/supabase-config.js, then complete the setup steps in supabase/README.md.";
    button.disabled = true;
  } else {
    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        showMessage("Could not check your sign-in session. Please try again.", "error");
        console.error("Checking the principal session failed:", error.message);
        return;
      }
      if (data.session) {
        button.disabled = true;
        continueIfPrincipal(data.session.user);
      }
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client) return;

    const values = new FormData(form);
    const email = String(values.get("email") || "").trim().toLowerCase();
    const password = String(values.get("password") || "");
    button.disabled = true;
    showMessage("Signing in…", "info");

    const { data, error } = await client.auth.signInWithPassword({
      email,
      password
    });
    form.elements.password.value = "";

    if (error || !data.user) {
      button.disabled = false;
      showMessage("Sign-in failed. Check your username and password, then try again.", "error");
      if (error) console.error("Principal sign-in failed:", error.message);
      return;
    }

    await continueIfPrincipal(data.user);
  });
})();
