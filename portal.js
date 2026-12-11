(() => {
  const config = window.THINKERS_SUPABASE;
  const createClient = window.supabase && window.supabase.createClient;
  const isConfigured = config
    && /^https:\/\/.+\.supabase\.co$/.test(config.url)
    && config.anonKey
    && !config.anonKey.includes("YOUR_");
  const client = isConfigured && createClient
    ? createClient(config.url, config.anonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
    })
    : null;

  const setupMessage = document.querySelector("#portal-setup");
  const signInView = document.querySelector("#sign-in-view");
  const signedInView = document.querySelector("#signed-in-view");
  const signInForm = document.querySelector("#sign-in-form");
  const signInMessage = document.querySelector("#sign-in-message");
  const profileUsername = document.querySelector("#profile-username");
  const profileRole = document.querySelector("#profile-role");
  const composer = document.querySelector("#announcement-composer");
  const accountManager = document.querySelector("#account-manager");
  const feed = document.querySelector("#news-feed");

  function showMessage(element, message, kind) {
    element.textContent = message;
    element.dataset.kind = kind || "info";
  }

  function usernameEmail(username) {
    return `${username.trim().toLowerCase()}@thinkersacademy.invalid`;
  }

  function setSignedOut() {
    signInView.hidden = false;
    signedInView.hidden = true;
    feed.replaceChildren();
    profileUsername.textContent = "";
    profileRole.textContent = "";
    composer.hidden = true;
    accountManager.hidden = true;
  }

  function addText(parent, tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(date);
  }

  function renderComment(comment) {
    const item = document.createElement("article");
    item.className = "portal-comment";
    const heading = document.createElement("div");
    heading.className = "portal-comment-head";
    addText(heading, "strong", "", comment.author?.username || "School member");
    addText(heading, "time", "", formatDate(comment.created_at));
    item.append(heading);
    addText(item, "p", "", comment.body);
    return item;
  }

  async function submitComment(postId, textarea, message, submitButton) {
    const body = textarea.value.trim();
    if (!body) {
      showMessage(message, "Write a message before posting.", "error");
      return;
    }

    submitButton.disabled = true;
    const { error } = await client.from("news_comments").insert({ post_id: postId, body });
    submitButton.disabled = false;
    if (error) {
      showMessage(message, "Your reply could not be posted. Please try again.", "error");
      console.error("Posting a portal reply failed:", error.message);
      return;
    }

    textarea.value = "";
    showMessage(message, "Reply posted.", "success");
    await loadFeed();
  }

  function renderPost(post) {
    const article = document.createElement("article");
    article.className = "portal-post";
    const meta = document.createElement("div");
    meta.className = "portal-post-meta";
    addText(meta, "strong", "", post.author?.username || "School member");
    addText(meta, "span", "tag", post.author?.role || "member");
    addText(meta, "time", "", formatDate(post.created_at));
    article.append(meta);
    addText(article, "h3", "", post.title);
    addText(article, "p", "", post.body);

    const comments = document.createElement("div");
    comments.className = "portal-comments";
    (post.news_comments || []).forEach((comment) => comments.append(renderComment(comment)));

    const form = document.createElement("form");
    form.className = "portal-form portal-comment-form";
    const label = document.createElement("label");
    label.textContent = "Reply";
    const textarea = document.createElement("textarea");
    textarea.name = "body";
    textarea.maxLength = 2000;
    textarea.rows = 2;
    textarea.required = true;
    textarea.setAttribute("aria-label", `Reply to ${post.title}`);
    label.append(textarea);
    const button = document.createElement("button");
    button.className = "button button-navy";
    button.type = "submit";
    button.textContent = "Reply";
    form.append(label, button);
    const message = document.createElement("p");
    message.className = "portal-message";
    message.setAttribute("role", "status");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      await submitComment(post.id, textarea, message, button);
    });

    comments.append(form, message);
    article.append(comments);
    return article;
  }

  async function loadFeed() {
    const feedMessage = document.querySelector("#feed-message");
    showMessage(feedMessage, "Loading school updates…", "info");
    const { data, error } = await client
      .from("news_posts")
      .select("id, title, body, created_at, author:profiles!news_posts_author_id_fkey(username, role), news_comments(id, body, created_at, author:profiles!news_comments_author_id_fkey(username))")
      .order("created_at", { ascending: false });

    if (error) {
      showMessage(feedMessage, "School updates could not be loaded. Please try again.", "error");
      console.error("Loading portal updates failed:", error.message);
      return;
    }

    feed.replaceChildren();
    if (!data.length) {
      const empty = document.createElement("p");
      empty.className = "portal-empty";
      empty.textContent = "There are no school updates yet.";
      feed.append(empty);
    } else {
      data.forEach((post) => feed.append(renderPost(post)));
    }
    showMessage(feedMessage, "", "info");
  }

  async function loadProfile(user) {
    signInView.hidden = true;
    signedInView.hidden = false;
    showMessage(document.querySelector("#feed-message"), "Loading your school portal…", "info");
    const { data: profile, error } = await client
      .from("profiles")
      .select("username, role")
      .eq("id", user.id)
      .single();

    if (error || !profile) {
      showMessage(signInMessage, "Your account is not set up for the school portal. Please contact the principal.", "error");
      console.error("Loading the school profile failed:", error?.message || "Profile not found");
      await client.auth.signOut();
      return;
    }

    profileUsername.textContent = profile.username;
    profileRole.textContent = profile.role;
    composer.hidden = !["principal", "teacher"].includes(profile.role);
    accountManager.hidden = profile.role !== "principal";
    await loadFeed();
  }

  if (!client) {
    setupMessage.hidden = false;
    setupMessage.textContent = "Portal setup is not complete. Add your Supabase project URL and public anon key to js/supabase-config.js, then complete the setup steps in supabase/README.md. No passwords or messages are stored by this page until a secure connection is configured.";
    signInForm.querySelector('button[type="submit"]').disabled = true;
  }

  signInForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!client) return;
    const formData = new FormData(signInForm);
    const username = String(formData.get("username") || "").trim().toLowerCase();
    const password = String(formData.get("password") || "");
    const button = signInForm.querySelector('button[type="submit"]');
    button.disabled = true;
    showMessage(signInMessage, "Signing in…", "info");
    const { error } = await client.auth.signInWithPassword({
      email: usernameEmail(username),
      password
    });
    button.disabled = false;
    signInForm.elements.password.value = "";
    if (error) {
      showMessage(signInMessage, "Sign-in failed. Check your username and password, then try again.", "error");
      console.error("Portal sign-in failed:", error.message);
      return;
    }
    showMessage(signInMessage, "", "info");
  });

  document.querySelector("#sign-out-button").addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) {
      showMessage(document.querySelector("#feed-message"), "Sign-out failed. Please try again.", "error");
      console.error("Portal sign-out failed:", error.message);
    }
  });

  document.querySelector("#refresh-feed").addEventListener("click", loadFeed);

  document.querySelector("#change-password-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const password = String(new FormData(form).get("password") || "");
    const button = form.querySelector('button[type="submit"]');
    const message = document.querySelector("#password-message");
    button.disabled = true;
    showMessage(message, "Updating password…", "info");
    const { error } = await client.auth.updateUser({ password });
    button.disabled = false;
    form.elements.password.value = "";
    if (error) {
      showMessage(message, "Your password could not be updated. Please try again.", "error");
      console.error("Updating a portal password failed:", error.message);
      return;
    }
    showMessage(message, "Your password has been updated.", "success");
  });

  document.querySelector("#announcement-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    showMessage(document.querySelector("#announcement-message"), "Publishing…", "info");
    const { error } = await client.from("news_posts").insert({
      title: String(values.get("title") || "").trim(),
      body: String(values.get("body") || "").trim()
    });
    button.disabled = false;
    if (error) {
      showMessage(document.querySelector("#announcement-message"), "The update could not be published. Please try again.", "error");
      console.error("Publishing a portal update failed:", error.message);
      return;
    }
    form.reset();
    showMessage(document.querySelector("#announcement-message"), "Update published.", "success");
    await loadFeed();
  });

  document.querySelector("#create-account-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const button = form.querySelector('button[type="submit"]');
    const message = document.querySelector("#account-message");
    button.disabled = true;
    showMessage(message, "Creating account…", "info");

    try {
      const { data: { session } } = await client.auth.getSession();
      if (!session) {
        showMessage(message, "Your session expired. Sign in again.", "error");
        return;
      }

      const response = await fetch(`${config.url}/functions/v1/create-school-account`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": config.anonKey,
          "Authorization": `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          username: String(values.get("username") || "").trim().toLowerCase(),
          password: String(values.get("password") || ""),
          role: String(values.get("role") || "")
        })
      });
      const result = await response.json();
      if (!response.ok) {
        showMessage(message, result.error || "The account could not be created.", "error");
        return;
      }

      form.reset();
      showMessage(message, `Created ${result.role} account “${result.username}”. Share its temporary password with the user securely.`, "success");
    } catch (error) {
      showMessage(message, "The account service could not be reached. Check the backend setup and try again.", "error");
      console.error("Calling the account-creation service failed:", error.message);
    } finally {
      button.disabled = false;
      form.elements.password.value = "";
    }
  });

  if (client) {
    client.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setSignedOut();
        return;
      }
      signInView.hidden = true;
      signedInView.hidden = false;
      window.setTimeout(() => loadProfile(session.user), 0);
    });
  }
})();
