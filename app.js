const firebaseConfig = {
  apiKey: "AIzaSyDtdUDua1Seawf8I60l-yDoSzukScTUw-c",
  authDomain: "https://firebaseapp.com",
  projectId: "pictride",
  storageBucket: "pictride.firebasestorage.app",
  messagingSenderId: "620601586613",
  appId: "1:620601586613:web:9cf6d0a7ada84f6c515ffc"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const ADMIN_EMAIL = "cakraproject.cp23@gmail.com";

let currentUser = null;
let userProfile = null;
let chosenRole = "fg";
let registerMode = false;
let allAlbums = [];
let allPhotographers = [];
let readerAlbum = null;
let readerSetIdx = 0;
let favorites = [];
let lightboxPhoto = null;
let editorAlbum = null;
let editorSetIdx = 0;
let avatarBase64 = "";

window.navTo = function (viewId) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.querySelectorAll(".nav-link").forEach((b) => b.classList.remove("active"));
  const target = document.getElementById("view-" + viewId);
  if (target) target.classList.add("active");
  const navBtn = document.getElementById("nav-" + viewId);
  if (navBtn) navBtn.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.toggleTheme = function () {
  const html = document.documentElement;
  html.setAttribute("data-theme", html.getAttribute("data-theme") === "dark" ? "light" : "dark");
};

window.openModal = function (id) {
  if (id === "modalCol") document.getElementById("colDate").valueAsDate = new Date();
  document.getElementById(id).classList.add("open");
};

window.closeModal = function (id) {
  document.getElementById(id).classList.remove("open");
};

window.chooseRole = function (role) {
  chosenRole = role;
  document.getElementById("role-fg").classList.toggle("active", role === "fg");
  document.getElementById("role-rider").classList.toggle("active", role === "rider");
};

window.toggleRegMode = function () {
  registerMode = !registerMode;
  document.getElementById("regExtras").style.display = registerMode ? "block" : "none";
  document.getElementById("authTitle").textContent = registerMode ? "Daftar Akun PictRide" : "Masuk ke PictRide";
  document.getElementById("authBtn").textContent = registerMode ? "Daftar Sekarang" : "Masuk";
  document.getElementById("toggleTxt").textContent = registerMode ? "Sudah punya akun?" : "Belum punya akun?";
  document.getElementById("toggleBtn").textContent = registerMode ? "Masuk di sini" : "Daftar sekarang";
  document.getElementById("authStatus").textContent = "";
};

window.signInGoogle = async function () {
  const statusEl = document.getElementById("authStatus");
  statusEl.textContent = "Membuka login Google...";
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    const res = await auth.signInWithPopup(provider);
    await ensureUserDoc(res.user, chosenRole);
    statusEl.textContent = "";
  } catch (err) {
    statusEl.textContent = "Gagal: " + err.message;
  }
};

window.signInEmail = async function () {
  const email = document.getElementById("authEmail").value.trim();
  const pass = document.getElementById("authPass").value;
  const statusEl = document.getElementById("authStatus");
  if (!email || pass.length < 6) {
    statusEl.textContent = "Isi email valid & password minimal 6 karakter.";
    return;
  }
  statusEl.textContent = "Memproses akun...";
  try {
    if (registerMode) {
      const name = document.getElementById("regName").value.trim() || email.split("@")[0];
      const wa = document.getElementById("regWa").value.trim();
      const ig = document.getElementById("regIg").value.trim().replace(/^@/, "");
      const res = await auth.createUserWithEmailAndPassword(email, pass);
      await ensureUserDoc(res.user, chosenRole, { name, whatsapp: wa, instagram: ig });
    } else {
      const res = await auth.signInWithEmailAndPassword(email, pass);
      await ensureUserDoc(res.user, chosenRole);
    }
    statusEl.textContent = "";
  } catch (err) {
    statusEl.textContent = "Gagal: " + err.message;
  }
};

window.doLogout = function () {
  auth.signOut();
};

async function ensureUserDoc(user, roleChoice, extra = {}) {
  const ref = db.collection("users").doc(user.uid);
  const snap = await ref.get();
  const isAdmin = (user.email || "").toLowerCase() === ADMIN_EMAIL;

  if (!snap.exists) {
    const data = {
      uid: user.uid,
      email: user.email || "",
      name: extra.name || user.displayName || (user.email ? user.email.split("@")[0] : "Studio"),
      role: isAdmin ? "admin" : roleChoice,
      status: isAdmin || roleChoice === "rider" ? "approved" : "pending",
      whatsapp: extra.whatsapp || "",
      instagram: extra.instagram || "",
      bio: "Official Motorsport Photographer at PictRide.",
      linkTitle: "",
      linkUrl: "",
      avatar: user.photoURL || "app-icon.png",
      createdAt: Date.now()
    };
    await ref.set(data);
    userProfile = data;
  } else {
    userProfile = snap.data();
    if (isAdmin && userProfile.role !== "admin") {
      await ref.update({ role: "admin", status: "approved" });
      userProfile.role = "admin";
      userProfile.status = "approved";
    }
  }
}

auth.onAuthStateChanged(async (user) => {
  currentUser = user;
  const authCard = document.getElementById("authCard");
  const studioDash = document.getElementById("studioDash");
  const navStudio = document.getElementById("nav-studio");

  if (!user) {
    authCard.style.display = "block";
    studioDash.style.display = "none";
    navStudio.textContent = "Studio / Login";
    return;
  }

  await ensureUserDoc(user, chosenRole);
  authCard.style.display = "none";
  studioDash.style.display = "block";
  navStudio.textContent = userProfile.name;
  document.getElementById("dashName").textContent = userProfile.name;
  document.getElementById("dashBadge").textContent =
    userProfile.role === "admin"
      ? "SUPER ADMIN • CAKRA HIKARI"
      : userProfile.role === "fg"
      ? "PHOTOGRAPHER • " + userProfile.status.toUpperCase()
      : "RIDERS ACCOUNT";

  document.getElementById("pendingBox").style.display = "none";
  document.getElementById("riderBox").style.display = "none";
  document.getElementById("fgBox").style.display = "none";

  if (userProfile.role === "rider") {
    document.getElementById("riderBox").style.display = "block";
  } else if (userProfile.status !== "approved" && userProfile.role !== "admin") {
    document.getElementById("pendingBox").style.display = "block";
  } else {
    document.getElementById("fgBox").style.display = "block";
    fillProfileInputs();
    await loadMyCollections();
    if (userProfile.role === "admin") {
      document.getElementById("stab-admin").style.display = "inline-block";
      await loadAdminPanel();
    }
  }
});

window.switchStudio = function (tab) {
  ["cols", "prof", "admin"].forEach((k) => {
    document.getElementById("stab-" + k).classList.toggle("active", k === tab);
    document.getElementById("spanel-" + k).style.display = k === tab ? "block" : "none";
  });
};

function fillProfileInputs() {
  document.getElementById("avatarPreview").src = userProfile.avatar || "app-icon.png";
  document.getElementById("profName").value = userProfile.name || "";
  document.getElementById("profBio").value = userProfile.bio || "";
  document.getElementById("profWa").value = userProfile.whatsapp || "";
  document.getElementById("profIg").value = userProfile.instagram || "";
  document.getElementById("profLinkTitle").value = userProfile.linkTitle || "";
  document.getElementById("profLinkUrl").value = userProfile.linkUrl || "";
  avatarBase64 = userProfile.avatar || "app-icon.png";
}

window.previewAvatarFile = async function (e) {
  const file = e.target.files[0];
  if (!file) return;
  avatarBase64 = await compressPhoto(file, 320, 0.78);
  document.getElementById("avatarPreview").src = avatarBase64;
};

window.saveFgProfile = async function () {
  const upd = {
    name: document.getElementById("profName").value.trim() || userProfile.name,
    bio: document.getElementById("profBio").value.trim(),
    whatsapp: document.getElementById("profWa").value.trim().replace(/[^0-9]/g, ""),
    instagram: document.getElementById("profIg").value.trim().replace(/^@/, ""),
    linkTitle: document.getElementById("profLinkTitle").value.trim(),
    linkUrl: document.getElementById("profLinkUrl").value.trim(),
    avatar: avatarBase64
  };
  await db.collection("users").doc(currentUser.uid).update(upd);
  Object.assign(userProfile, upd);
  document.getElementById("dashName").textContent = userProfile.name;
  alert("Profil & Bio berhasil disimpan!");
  await loadHomeData();
};

async function loadAdminPanel() {
  const snap = await db.collection("users").get();
  const listEl = document.getElementById("adminUsersWrap");
  listEl.innerHTML = "";
  snap.forEach((doc) => {
    const u = doc.data();
    if (u.role === "admin") return;
    const row = document.createElement("div");
    row.className = "admin-row";
    row.innerHTML = `
      <div>
        <strong>${u.name}</strong> <span class="badge">${u.role.toUpperCase()} • ${u.status.toUpperCase()}</span>
        <div class="muted">${u.email} • WA: ${u.whatsapp || "-"} • IG: @${u.instagram || "-"}</div>
      </div>
      <div style="display:flex;gap:6px;">
        ${u.role === "fg" && u.status !== "approved" ? `<button type="button" class="btn-dark" onclick="setFgApproval('${u.uid}','approved')">Setujui FG</button>` : ""}
        ${u.role === "fg" && u.status === "approved" ? `<button type="button" class="btn-outline" onclick="setFgApproval('${u.uid}','pending')">Tangguhkan</button>` : ""}
        <button type="button" class="btn-danger" onclick="deleteAccount('${u.uid}')">Hapus</button>
      </div>
    `;
    listEl.appendChild(row);
  });
}

window.setFgApproval = async function (uid, status) {
  await db.collection("users").doc(uid).update({ status });
  await loadAdminPanel();
  await loadHomeData();
};

