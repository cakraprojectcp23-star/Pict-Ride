import { initializeApp } from "https://gstatic.com";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://gstatic.com";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  addDoc,
  query,
  where
} from "https://gstatic.com";

const firebaseConfig = {
  apiKey: "TEMPEL_API_KEY_FIREBASE_KAMU_DI_SINI",
  authDomain: "https://firebaseapp.com",
  projectId: "pictride",
  storageBucket: "pictride.firebasestorage.app",
  messagingSenderId: "842109531204",
  appId: "1:842109531204:web:pictride88a9c1"
};

const ADMIN_EMAIL = "cakraproject.cp23@gmail.com";
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

let currentUser = null;
let currentProfile = null;
let selectedRole = "fg";
let isRegisterMode = false;
let allCollections = [];
let allPhotographers = [];
let activeReaderCol = null;
let activeReaderSetIndex = 0;
let favorites = [];
let lightboxPhoto = null;
let activeEditorCol = null;
let activeEditorSetIdx = -1;
let pendingAvatarBase64 = "";

// NAVIGASI & TEMA
window.switchTab = function (tabName) {
  document.querySelectorAll(".view-section").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((el) => el.classList.remove("active"));
  const target = document.getElementById("view-" + tabName);
  if (target) target.classList.add("active");
  const navBtn = document.getElementById("nav-" + tabName);
  if (navBtn) navBtn.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.toggleTheme = function () {
  const html = document.documentElement;
  const next = html.getAttribute("data-theme") === "light" ? "dark" : "light";
  html.setAttribute("data-theme", next);
};

// LOGIN & DAFTAR
window.selectRole = function (role) {
  selectedRole = role;
  document.getElementById("role-fg").classList.toggle("active", role === "fg");
  document.getElementById("role-rider").classList.toggle("active", role === "rider");
};

window.toggleAuthMode = function () {
  isRegisterMode = !isRegisterMode;
  document.getElementById("registerExtraFields").style.display = isRegisterMode ? "block" : "none";
  document.getElementById("authHeading").textContent = isRegisterMode ? "Daftar Akun PictRide" : "Masuk ke PictRide";
  document.getElementById("authSubmitBtn").textContent = isRegisterMode ? "Create Account" : "Sign In";
  document.getElementById("authTogglePrompt").textContent = isRegisterMode ? "Sudah punya akun?" : "Belum punya akun?";
  document.getElementById("authToggleLink").textContent = isRegisterMode ? "Sign In" : "Daftar sekarang";
  document.getElementById("authFeedback").textContent = "";
};

function setFeedback(msg) {
  document.getElementById("authFeedback").textContent = msg;
}

window.loginWithGoogle = async function () {
  setFeedback("Membuka jendela login Google...");
  try {
    const res = await signInWithPopup(auth, googleProvider);
    await ensureUserDocument(res.user, selectedRole);
    setFeedback("");
  } catch (err) {
    setFeedback("Login Google gagal: " + (err.message || err.code));
  }
};

window.submitEmailAuth = async function () {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  if (!email || password.length < 6) {
    setFeedback("Isi email yang valid dan password minimal 6 karakter.");
    return;
  }
  setFeedback("Memproses akun...");
  try {
    if (isRegisterMode) {
      const name = document.getElementById("regName").value.trim() || email.split("@")[0];
      const wa = document.getElementById("regWa").value.trim();
      const ig = document.getElementById("regIg").value.trim().replace(/^@/, "");
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await ensureUserDocument(cred.user, selectedRole, { name, whatsapp: wa, instagram: ig });
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await ensureUserDocument(cred.user, selectedRole);
    }
    setFeedback("");
  } catch (err) {
    setFeedback("Gagal: " + (err.message || err.code));
  }
};

async function ensureUserDocument(user, roleChoice, extra = {}) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  const isAdmin = user.email && user.email.toLowerCase() === ADMIN_EMAIL;

  if (!snap.exists()) {
    const profileData = {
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
    await setDoc(ref, profileData);
    currentProfile = profileData;
  } else {
    currentProfile = snap.data();
    if (isAdmin && currentProfile.role !== "admin") {
      await updateDoc(ref, { role: "admin", status: "approved" });
      currentProfile.role = "admin";
      currentProfile.status = "approved";
    }
  }
}

window.logoutUser = async function () {
  await signOut(auth);
};

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  const authBox = document.getElementById("authContainer");
  const dashBox = document.getElementById("dashboardContainer");
  const navStudio = document.getElementById("nav-studio");

  if (!user) {
    currentProfile = null;
    authBox.style.display = "flex";
    dashBox.style.display = "none";
    navStudio.textContent = "Studio / Login";
    return;
  }

  await ensureUserDocument(user, selectedRole);
  authBox.style.display = "none";
  dashBox.style.display = "block";
  navStudio.textContent = currentProfile.name || "Studio";

  document.getElementById("dashUserName").textContent = currentProfile.name;
  document.getElementById("dashRoleBadge").textContent =
    currentProfile.role === "admin"
      ? "SUPER ADMIN • CAKRA HIKARI"
      : currentProfile.role === "fg"
      ? "PHOTOGRAPHER • " + currentProfile.status.toUpperCase()
      : "RIDERS ACCOUNT";

  const pendingEl = document.getElementById("pendingNotice");
  const riderEl = document.getElementById("riderDashboard");
  const fgEl = document.getElementById("fgWorkspace");

  pendingEl.style.display = "none";
  riderEl.style.display = "none";
  fgEl.style.display = "none";

  if (currentProfile.role === "rider") {
    riderEl.style.display = "block";
  } else if (currentProfile.status !== "approved" && currentProfile.role !== "admin") {
    pendingEl.style.display = "block";
  } else {
    fgEl.style.display = "block";
    fillProfileForm();
    await loadMyCollections();
    if (currentProfile.role === "admin") {
      document.getElementById("stab-admin").style.display = "inline-block";
      await loadAdminUsers();
    } else {
      document.getElementById("stab-admin").style.display = "none";
    }
  }
});

// STUDIO TABS
window.switchStudioTab = function (tab) {
  document.querySelectorAll(".studio-tab").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".studio-panel").forEach((p) => p.classList.remove("active"));
  document.getElementById("stab-" + tab).classList.add("active");
  document.getElementById("spanel-" + tab).classList.add("active");
};

// PROFIL & BIO FG
function fillProfileForm() {
  if (!currentProfile) return;
  document.getElementById("editAvatarPreview").src = currentProfile.avatar || "app-icon.png";
  document.getElementById("profName").value = currentProfile.name || "";
  document.getElementById("profBio").value = currentProfile.bio || "";
  document.getElementById("profWa").value = currentProfile.whatsapp || "";
  document.getElementById("profIg").value = currentProfile.instagram || "";
  document.getElementById("profLinkTitle").value = currentProfile.linkTitle || "";
  document.getElementById("profLinkUrl").value = currentProfile.linkUrl || "";
  pendingAvatarBase64 = currentProfile.avatar || "";
}

window.handleAvatarChange = async function (e) {
  const file = e.target.files[0];
  if (!file) return;
  pendingAvatarBase64 = await compressImage(file, 320, 0.78);
  document.getElementById("editAvatarPreview").src = pendingAvatarBase64;
};

window.saveProfileSettings = async function () {
  if (!currentUser) return;
  const updates = {
    name: document.getElementById("profName").value.trim() || currentProfile.name,
    bio: document.getElementById("profBio").value.trim(),
    whatsapp: document.getElementById("profWa").value.trim().replace(/[^0-9]/g, ""),
    instagram: document.getElementById("profIg").value.trim().replace(/^@/, ""),
    linkTitle: document.getElementById("profLinkTitle").value.trim(),
    linkUrl: document.getElementById("profLinkUrl").value.trim(),
    avatar: pendingAvatarBase64 || "app-icon.png"
  };
  await updateDoc(doc(db, "users", currentUser.uid), updates);
  Object.assign(currentProfile, updates);
  document.getElementById("dashUserName").textContent = currentProfile.name;
  alert("Profil & Bio berhasil disimpan!");
  await loadPublicData();
};

// PANEL ADMIN (CAKRA HIKARI)
async function loadAdminUsers() {
  const container = document.getElementById("adminUsersList");
  const snap = await getDocs(collection(db, "users"));
  container.innerHTML = "";
  snap.forEach((docSnap) => {
    const u = docSnap.data();
    if (u.role === "admin") return;
    const card = document.createElement("div");
    card.className = "admin-user-card";
