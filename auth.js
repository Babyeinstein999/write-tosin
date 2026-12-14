const SUPABASE_URL = "https://jrkmwncfequccpgjxgbu.supabase.co/";
const SUPABASE_KEY = "sb_publishable_LhjF3PG4hAgRUsATxEt3ug_TQitCBGq";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const dlg = document.getElementById("authDialog");
const authBtn = document.getElementById("authBtn");
const msg = document.getElementById("authMsg");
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

function showUser(u) {
  user = u;
  authBtn.textContent = u ? "Sign out" : "Sign up";
  if (typeof updateLeft === "function") updateLeft();
  document.getElementById("userBadge").hidden = !u;
  document.getElementById("histBtn").hidden = !u;
  if (u) {
    const first = (u.user_metadata && u.user_metadata.first_name) || "";
    const label = first || u.email.split("@")[0];
    document.getElementById("avatar").textContent = label.charAt(0).toUpperCase();
    document.getElementById("userName").textContent = first ? "Hi, " + first : u.email;
  }
}

authBtn.addEventListener("click", async () => {
  if (user) { await db.auth.signOut(); return; }
  setMode("signup");
  dlg.showModal();
});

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
  } else {
    result = await db.auth.signInWithPassword({ email, password });
  }

  submit.disabled = false;
  if (result.error) { msg.textContent = result.error.message; return; }

  if (mode === "signup" && !result.data.session) {
    msg.textContent = "Check your email and click the link to confirm your account.";
  } else {
    dlg.close();
  }
});

db.auth.getSession().then(({ data }) => showUser(data.session ? data.session.user : null));
db.auth.onAuthStateChange((_event, session) => showUser(session ? session.user : null));
