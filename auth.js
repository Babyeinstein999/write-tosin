const SUPABASE_URL = "https://jrkmwncfequccpgjxgbu.supabase.co/";
const SUPABASE_KEY = "sb_publishable_LhjF3PG4hAgRUsATxEt3ug_TQitCBGq";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const dlg = document.getElementById("authDialog");
const authBtn = document.getElementById("authBtn");
const msg = document.getElementById("authMsg");
const profileDlg = document.getElementById("profileDialog");
const profileBtn = document.getElementById("profileBtn");
const profileMenu = document.getElementById("profileMenu");
const mobileNavToggle = document.getElementById("mobileNavToggle");
const mobileNavMenu = document.getElementById("mobileNavMenu");
mobileNavToggle.addEventListener("click", () => {
  const opening = mobileNavMenu.hidden; mobileNavMenu.hidden = !opening;
  mobileNavToggle.setAttribute("aria-expanded", String(opening));
});
mobileNavMenu.addEventListener("click", e => { if (e.target.closest("a")) { mobileNavMenu.hidden = true; mobileNavToggle.setAttribute("aria-expanded", "false"); } });
let mode = "signup";
let user = null;

function setMode(m) {
  mode = m;
  const up = m === "signup";
  document.getElementById("authTitle").textContent = up ? "Sign up" : "Sign in";
  document.getElementById("nameRow").hidden = !up;
  document.getElementById("authSubmit").textContent = up ? "Create an account" : "Sign in";
  document.getElementById("authSwitchText").textContent = up ? "Already have an account? " : "New here? ";
  document.getElementById("authSwitch").textContent = up ? "Sign in" : "Sign up";
  document.getElementById("password").autocomplete = up ? "new-password" : "current-password";
  msg.textContent = "";
}

function avatarSource(u) {
  return u?.user_metadata?.avatar_url || u?.user_metadata?.picture || u?.user_metadata?.avatar || "";
}

function paintAvatar(target, u, fallback) {
  target.replaceChildren();
  const src = avatarSource(u);
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => { target.textContent = fallback; };
    target.append(img);
  } else target.textContent = fallback;
}

function showUser(u) {
  user = u;
  authBtn.hidden = !!u;
  profileBtn.hidden = !u;
  if (typeof updateLeft === "function") updateLeft();
  if (u) {
    const meta = u.user_metadata || {};
    const first = meta.first_name || "";
    const label = first || (u.email || "User").split("@")[0];
    const initial = label.charAt(0).toUpperCase() || "T";
    paintAvatar(document.getElementById("avatar"), u, initial);
    document.getElementById("menuName").textContent = [first, meta.last_name || ""].filter(Boolean).join(" ") || "Your account";
    document.getElementById("menuEmail").textContent = u.email || "";
    paintAvatar(document.getElementById("menuAvatar"), u, initial);
    refreshMenuPlan();
    paintAvatar(document.getElementById("profilePreview"), u, initial);
    document.getElementById("profileFirst").value = first;
    document.getElementById("profileEmail").textContent = u.email || "";
    document.getElementById("profileLast").value = meta.last_name || "";
  }
}

authBtn.addEventListener("click", () => {
  setMode("signup");
  dlg.showModal();
});
profileBtn.addEventListener("click", () => {
  const opening = profileMenu.hidden;
  profileMenu.hidden = !opening;
  profileBtn.setAttribute("aria-expanded", String(opening));
});
document.getElementById("menuMyProfile").addEventListener("click", () => { profileMenu.hidden = true; profileBtn.setAttribute("aria-expanded", "false"); profileDlg.showModal(); });
document.getElementById("menuMyPlan").addEventListener("click", () => { profileMenu.hidden = true; profileBtn.setAttribute("aria-expanded", "false"); document.getElementById("planDialog").showModal(); });
document.getElementById("menuHistory").addEventListener("click", () => { profileMenu.hidden = true; profileBtn.setAttribute("aria-expanded", "false"); if (typeof openHistory === "function") openHistory(); });
document.getElementById("menuSettings").addEventListener("click", () => { profileMenu.hidden = true; profileBtn.setAttribute("aria-expanded", "false"); const b = document.querySelector(".wt-theme-toggle"); if (b) b.click(); });
document.getElementById("menuSignOut").addEventListener("click", async () => { const r = await db.auth.signOut(); if (r.error) alert(r.error.message); else { profileMenu.hidden = true; profileBtn.setAttribute("aria-expanded", "false"); } });
document.addEventListener("click", e => { if (!profileMenu.hidden && !profileMenu.contains(e.target) && !profileBtn.contains(e.target)) { profileMenu.hidden = true; profileBtn.setAttribute("aria-expanded", "false"); } });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !profileMenu.hidden) { profileMenu.hidden = true; profileBtn.setAttribute("aria-expanded", "false"); profileBtn.focus(); } });
document.getElementById("profileClose").addEventListener("click", () => profileDlg.close());
document.getElementById("authSwitch").addEventListener("click", () => setMode(mode === "signup" ? "signin" : "signup"));
document.getElementById("authClose").addEventListener("click", () => dlg.close());

document.getElementById("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const submit = document.getElementById("authSubmit");
  submit.disabled = true;
  msg.textContent = "Please wait...";
  let result;
  if (mode === "signup") {
    result = await db.auth.signUp({
      email, password,
      options: { data: {
        first_name: document.getElementById("firstName").value.trim(),
        last_name: document.getElementById("lastName").value.trim()
      } }
    });
  } else result = await db.auth.signInWithPassword({ email, password });
  submit.disabled = false;
  if (result.error) { msg.textContent = result.error.message; return; }
  if (mode === "signup" && !result.data.session) {
    msg.textContent = "Check your email and click the link to confirm your account.";
  } else dlg.close();
});

document.getElementById("profileForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!user) return;
  const save = document.getElementById("profileSave");
  const status = document.getElementById("profileMsg");
  const fileInput = document.getElementById("profilePhoto");
  const file = fileInput.files && fileInput.files[0];
  const first = document.getElementById("profileFirst").value.trim();
  const last = document.getElementById("profileLast").value.trim();
  save.disabled = true;
  status.textContent = "Saving your profile…";
  try {
    const metadata = { ...user.user_metadata, first_name: first, last_name: last };
    if (file) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
        throw new Error("Choose a JPG, PNG or WebP image under 2 MB.");
      }
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = user.id + "/avatar." + ext;
      const previousPath = user.user_metadata?.avatar_path;
      const { error: uploadError } = await db.storage.from("avatars").upload(path, file, {
        upsert: true, contentType: file.type, cacheControl: "3600"
      });
      if (uploadError) throw uploadError;
      const { data } = db.storage.from("avatars").getPublicUrl(path);
      metadata.avatar_url = data.publicUrl + "?v=" + Date.now();
      metadata.avatar_path = path;
      if (previousPath && previousPath !== path) await db.storage.from("avatars").remove([previousPath]);
    }
    const { data, error } = await db.auth.updateUser({ data: metadata });
    if (error) throw error;
    showUser(data.user);
    fileInput.value = "";
    status.textContent = "Profile updated.";
  } catch (error) {
    status.textContent = error.message || "Couldn't update your profile. Please try again.";
  } finally { save.disabled = false; }
});

document.getElementById("removePhoto").addEventListener("click", async () => {
  if (!user) return;
  const status = document.getElementById("profileMsg");
  status.textContent = "Removing your custom photo…";
  const previousPath = user.user_metadata?.avatar_path;
  const { data, error } = await db.auth.updateUser({
    data: { ...user.user_metadata, avatar_url: null, avatar_path: null }
  });
  if (error) { status.textContent = error.message; return; }
  if (previousPath) await db.storage.from("avatars").remove([previousPath]);
  showUser(data.user);
  status.textContent = "Custom photo removed.";
});

async function signOut() {
  const { error } = await db.auth.signOut();
  if (error) document.getElementById("profileMsg").textContent = error.message;
  else profileDlg.close();
}


async function refreshMenuPlan() {
  const planLabel = document.getElementById("menuPlan"), usageLabel = document.getElementById("menuUsage");
  planLabel.textContent = "Checking plan…"; usageLabel.textContent = "Loading usage";
  try {
    const { data } = await db.auth.getSession(), token = data.session?.access_token;
    if (!token) throw new Error("No active session");
    const response = await fetch("/api/humanize", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ usageOnly: true }) });
    const result = await response.json(); if (!response.ok || !result.usage) throw new Error("Usage unavailable");
    const usage = result.usage, plan = String(usage.plan || "free");
    planLabel.textContent = plan === "admin" ? "Admin account" : plan.charAt(0).toUpperCase() + plan.slice(1) + " plan";
    if (usage.limit == null) usageLabel.textContent = plan === "admin" ? "Unlimited access" : "Active subscription";
    else usageLabel.textContent = Math.max(0, Number(usage.limit) - Number(usage.used || 0)) + " rewrites remaining";
  } catch { planLabel.textContent = "Plan details"; usageLabel.textContent = "Usage details unavailable"; }
}
db.auth.getSession().then(({ data }) => showUser(data.session ? data.session.user : null));
db.auth.onAuthStateChange((_event, session) => showUser(session ? session.user : null));
