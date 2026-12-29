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
let albums = [];
let fgs = [];
let curAlbum = null;
let curFolderIdx = 0;
let favs = [];
let zoomedPhoto = null;
let editAlbum = null;
let editFolderIdx = 0;
let avatarData = "";

window.openPage = function (id) {
  document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  document.getElementById("p-" + id).classList.add("active");
  const btn = document.getElementById("m-" + id);
  if (btn) btn.classList.add("active");
  if (id === "fg") closeFgDetail();
  window.scrollTo(0, 0);
};

window.toggleTheme = function () {
  const h = document.documentElement;
  h.setAttribute("data-theme", h.getAttribute("data-theme") === "light" ? "dark" : "light");
};

window.openModal = function (id) {
  if (id === "modalNewAlbum") document.getElementById("mDate").valueAsDate = new Date();
  document.getElementById(id).classList.add("open");
};

window.closeModal = function (id) {
  document.getElementById(id).classList.remove("open");
};

window.setRole = function (role) {
  chosenRole = role;
  document.getElementById("r-fg").classList.toggle("active", role === "fg");
  document.getElementById("r-rider").classList.toggle("active", role === "rider");
};

window.toggleAuthMode = function () {
  registerMode = !registerMode;
  document.getElementById("regFields").style.display = registerMode ? "block" : "none";
  document.getElementById("authTitle").textContent = registerMode ? "Daftar Akun Baru" : "Masuk ke PictRide";
  document.getElementById("btnEmailSubmit").textContent = registerMode ? "Daftar Sekarang" : "Masuk";
  document.getElementById("toggleInfo").textContent = registerMode ? "Sudah punya akun?" : "Belum punya akun?";
  document.getElementById("toggleLink").textContent = registerMode ? "Masuk di sini" : "Daftar sekarang";
  document.getElementById("authMsg").textContent = "";
};

window.loginGoogle = async function () {
  const msg = document.getElementById("authMsg");
  msg.textContent = "Membuka login Google...";
  try {
    const provider = new firebase.auth.GoogleAuthProvider();
    const res = await auth.signInWithPopup(provider);
    await syncUserDoc(res.user, chosenRole);
    msg.textContent = "";
  } catch (err) {
    msg.textContent = "Gagal: " + err.message;
  }
};

window.submitEmail = async function () {
  const email = document.getElementById("inEmail").value.trim();
  const pass = document.getElementById("inPass").value;
  const msg = document.getElementById("authMsg");
  if (!email || pass.length < 6) {
    msg.textContent = "Masukkan email valid & password minimal 6 karakter.";
    return;
  }
  msg.textContent = "Memproses...";
  try {
    if (registerMode) {
      const name = document.getElementById("inName").value.trim() || email.split("@")[0];
      const wa = document.getElementById("inWa").value.trim();
      const ig = document.getElementById("inIg").value.trim().replace(/^@/, "");
      const res = await auth.createUserWithEmailAndPassword(email, pass);
      await syncUserDoc(res.user, chosenRole, { name, whatsapp: wa, instagram: ig });
    } else {
      const res = await auth.signInWithEmailAndPassword(email, pass);
      await syncUserDoc(res.user, chosenRole);
    }
    msg.textContent = "";
  } catch (err) {
    msg.textContent = "Gagal: " + err.message;
  }
};

window.logoutNow = function () {
  auth.signOut();
};

async function syncUserDoc(user, roleChoice, extra = {}) {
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
      bio: "Fotografer Otomotif di PictRide.",
      linkName: "",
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
  const authSec = document.getElementById("authSection");
  const dashSec = document.getElementById("dashSection");
  const mStudio = document.getElementById("m-studio");

  if (!user) {
    authSec.style.display = "block";
    dashSec.style.display = "none";
    mStudio.textContent = "Masuk / Studio";
    return;
  }

  await syncUserDoc(user, chosenRole);
  authSec.style.display = "none";
  dashSec.style.display = "block";
  mStudio.textContent = userProfile.name;
  document.getElementById("userTitle").textContent = userProfile.name;
  document.getElementById("userBadge").textContent =
    userProfile.role === "admin"
      ? "ADMIN UTAMA • CAKRA HIKARI"
      : userProfile.role === "fg"
      ? "FG • " + userProfile.status.toUpperCase()
      : "AKUN RIDERS";

  document.getElementById("boxPending").style.display = "none";
  document.getElementById("boxRider").style.display = "none";
  document.getElementById("boxFg").style.display = "none";

  if (userProfile.role === "rider") {
    document.getElementById("boxRider").style.display = "block";
  } else if (userProfile.status !== "approved" && userProfile.role !== "admin") {
    document.getElementById("boxPending").style.display = "block";
  } else {
    document.getElementById("boxFg").style.display = "block";
    loadProfileForm();
    await loadMyAlbums();
    if (userProfile.role === "admin") {
      document.getElementById("st-admin").style.display = "inline-block";
      await loadAdminUsers();
    }
  }
});

window.openStudioTab = function (t) {
  ["album", "profil", "admin"].forEach((k) => {
    document.getElementById("st-" + k).classList.toggle("active", k === t);
    document.getElementById("sp-" + k).style.display = k === t ? "block" : "none";
  });
};

function loadProfileForm() {
  document.getElementById("prevAvatar").src = userProfile.avatar || "app-icon.png";
  document.getElementById("pName").value = userProfile.name || "";
  document.getElementById("pBio").value = userProfile.bio || "";
  document.getElementById("pWa").value = userProfile.whatsapp || "";
  document.getElementById("pIg").value = userProfile.instagram || "";
  document.getElementById("pLinkName").value = userProfile.linkName || "";
  document.getElementById("pLinkUrl").value = userProfile.linkUrl || "";
  avatarData = userProfile.avatar || "app-icon.png";
}

window.changeAvatar = async function (e) {
  const f = e.target.files[0];
  if (!f) return;
  avatarData = await resizeImg(f, 300, 0.78);
  document.getElementById("prevAvatar").src = avatarData;
};

window.saveProfile = async function () {
  const upd = {
    name: document.getElementById("pName").value.trim() || userProfile.name,
    bio: document.getElementById("pBio").value.trim(),
    whatsapp: document.getElementById("pWa").value.trim().replace(/[^0-9]/g, ""),
    instagram: document.getElementById("pIg").value.trim().replace(/^@/, ""),
    linkName: document.getElementById("pLinkName").value.trim(),
    linkUrl: document.getElementById("pLinkUrl").value.trim(),
    avatar: avatarData
  };
  await db.collection("users").doc(currentUser.uid).update(upd);
  Object.assign(userProfile, upd);
  alert("Profil berhasil disimpan!");
  loadAllPublic();
};

async function loadAdminUsers() {
  const snap = await db.collection("users").get();
  const box = document.getElementById("adminList");
  box.innerHTML = "";
  snap.forEach((doc) => {
    const u = doc.data();
    if (u.role === "admin") return;
    const div = document.createElement("div");
    div.className = "panel-box row-between";
    div.innerHTML = `
      <div>
        <strong>${u.name}</strong> (${u.role.toUpperCase()} - ${u.status.toUpperCase()})
        <div class="muted-sm">${u.email} • WA: ${u.whatsapp || "-"}</div>
      </div>
      <div style="display:flex;gap:6px;">
        ${u.role === "fg" && u.status !== "approved" ? `<button type="button" class="btn" onclick="setFgStatus('${u.uid}','approved')">Setujui</button>` : ""}
        ${u.role === "fg" && u.status === "approved" ? `<button type="button" class="btn-ghost" onclick="setFgStatus('${u.uid}','pending')">Tangguhkan</button>` : ""}
        <button type="button" class="btn-danger" onclick="delUser('${u.uid}')">Hapus</button>
      </div>
    `;
    box.appendChild(div);
  });
}

window.setFgStatus = async function (uid, status) {
  await db.collection("users").doc(uid).update({ status });
  loadAdminUsers();
  loadAllPublic();
};

window.delUser = async function (uid) {
  if (!confirm("Hapus akun ini?")) return;
  await db.collection("users").doc(uid).delete();
  loadAdminUsers();
  loadAllPublic();
};

window.saveNewAlbum = async function () {
  const title = document.getElementById("mTitle").value.trim();
  const date = document.getElementById("mDate").value;
  const startTime = document.getElementById("mStart").value;
  const endTime = document.getElementById("mEnd").value;
