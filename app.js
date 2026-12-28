const firebaseConfig = {
  apiKey: "AIzaSyDummyKeyReplaceWithActual",
  authDomain: "pictride.firebaseapp.com",
  projectId: "pictride",
  storageBucket: "pictride.firebasestorage.app",
  messagingSenderId: "840035376258",
  appId: "1:840035376258:web:pictrideapp"
};

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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
let activeLightboxPhoto = null;
let favoritePhotos = [];

let activeEditorColId = null;
let activeEditorSetIndex = null;
let tempAvatarDataUrl = "";

// Theme setup
const savedTheme = localStorage.getItem("pictride_theme") || "light";
document.documentElement.setAttribute("data-theme", savedTheme);

window.toggleTheme = () => {
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("pictride_theme", next);
};

// Navigation
window.switchTab = (tabName) => {
  document.querySelectorAll(".view-section").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach((el) => el.classList.remove("active"));

  const targetView = document.getElementById("view-" + tabName);
  if (targetView) targetView.classList.add("active");

  const targetNav = document.getElementById("nav-" + tabName);
  if (targetNav) targetNav.classList.add("active");

  if (tabName === "galleries") loadPublicData();
  if (tabName === "photographers") {
    closeFgPublicProfile();
    loadPublicData();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
};

// Auth UI Toggles
window.selectRole = (role) => {
  selectedRole = role;
  document.getElementById("role-fg").classList.toggle("active", role === "fg");
  document.getElementById("role-rider").classList.toggle("active", role === "rider");
  updateAuthFieldsVisibility();
};

window.toggleAuthMode = () => {
  isRegisterMode = !isRegisterMode;
  document.getElementById("authHeading").textContent = isRegisterMode ? "Daftar Akun PictRide" : "Masuk ke PictRide";
  document.getElementById("authSubmitBtn").textContent = isRegisterMode ? "Buat Akun" : "Masuk Sekarang";
  document.getElementById("authTogglePrompt").textContent = isRegisterMode ? "Sudah punya akun?" : "Belum punya akun?";
  document.getElementById("authToggleLink").textContent = isRegisterMode ? "Masuk di sini" : "Daftar di sini";
  document.getElementById("authFeedback").textContent = "";
  updateAuthFieldsVisibility();
};

function updateAuthFieldsVisibility() {
  const extra = document.getElementById("registerExtraFields");
  if (!extra) return;
  extra.style.display = isRegisterMode ? "block" : "none";
  const waInput = document.getElementById("regWa");
  const igInput = document.getElementById("regIg");
  if (waInput) waInput.style.display = selectedRole === "fg" ? "block" : "none";
  if (igInput) igInput.style.display = selectedRole === "fg" ? "block" : "none";
}

function setAuthFeedback(msg, isError = true) {
  const el = document.getElementById("authFeedback");
  if (!el) return;
  el.style.color = isError ? "#e11d48" : "#10b981";
  el.textContent = msg;
}

// Google Sign-In
window.loginWithGoogle = async () => {
  setAuthFeedback("Menghubungkan ke Google...", false);
  try {
    const result = await signInWithPopup(auth, googleProvider);
    await ensureUserProfile(result.user, selectedRole);
    setAuthFeedback("");
  } catch (err) {
    setAuthFeedback("Gagal masuk Google: " + (err.message || "Coba lagi"));
  }
};

// Email/Password Auth
window.submitEmailAuth = async () => {
  const email = document.getElementById("authEmail").value.trim();
  const pass = document.getElementById("authPassword").value;
  if (!email || !pass) {
    setAuthFeedback("Isi email dan password terlebih dahulu.");
    return;
  }

  setAuthFeedback("Memproses akun...", false);
  try {
    if (isRegisterMode) {
      const name = document.getElementById("regName").value.trim() || email.split("@")[0];
      const wa = document.getElementById("regWa").value.trim();
      const ig = document.getElementById("regIg").value.trim().replace(/^@/, "");
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await ensureUserProfile(cred.user, selectedRole, { name, wa, ig });
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      await ensureUserProfile(cred.user, selectedRole);
    }
    setAuthFeedback("");
  } catch (err) {
    setAuthFeedback("Error: " + (err.message || "Periksa kembali email/password"));
  }
};

async function ensureUserProfile(user, preferredRole = "fg", extra = {}) {
  const userRef = doc(db, "users", user.uid);
  const snap = await getDoc(userRef);
  const isAdmin = (user.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();

  if (!snap.exists()) {
    const role = isAdmin ? "admin" : preferredRole;
    const status = isAdmin || role === "rider" ? "approved" : "pending";
    const profileData = {
      uid: user.uid,
      email: user.email || "",
      name: extra.name || user.displayName || (user.email ? user.email.split("@")[0] : "Fotografer"),
      role,
      status,
      wa: extra.wa || "",
      ig: extra.ig || "",
      bio: "",
      linkTitle: "",
      linkUrl: "",
      avatar: user.photoURL || "app-icon.png",
      createdAt: serverTimestamp()
    };
    await setDoc(userRef, profileData);
    currentProfile = profileData;
  } else {
    currentProfile = snap.data();
    if (isAdmin && (currentProfile.role !== "admin" || currentProfile.status !== "approved")) {
      await updateDoc(userRef, { role: "admin", status: "approved" });
      currentProfile.role = "admin";
      currentProfile.status = "approved";
    }
  }
}

window.logoutUser = async () => {
  await signOut(auth);
  currentUser = null;
  currentProfile = null;
  renderAuthState();
};

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (user) {
    await ensureUserProfile(user, selectedRole);
  } else {
    currentProfile = null;
  }
  renderAuthState();
  loadPublicData();
});

function renderAuthState() {
  const authBox = document.getElementById("authContainer");
  const dashBox = document.getElementById("dashboardContainer");
  const navStudioBtn = document.getElementById("nav-studio");

  if (!currentUser || !currentProfile) {
    authBox.style.display = "flex";
    dashBox.style.display = "none";
    navStudioBtn.textContent = "Masuk / Daftar";
    return;
  }

  authBox.style.display = "none";
  dashBox.style.display = "block";
  navStudioBtn.textContent = "Dashboard";

  document.getElementById("dashUserName").textContent = currentProfile.name || currentProfile.email;
  const badge = document.getElementById("dashRoleBadge");

  const pendingNotice = document.getElementById("pendingNotice");
  const riderDash = document.getElementById("riderDashboard");
  const fgWorkspace = document.getElementById("fgWorkspace");
  const adminTab = document.getElementById("stab-admin");

  pendingNotice.style.display = "none";
  riderDash.style.display = "none";
  fgWorkspace.style.display = "none";
  adminTab.style.display = "none";

  if (currentProfile.role === "rider") {
    badge.textContent = "AKUN RIDERS";
    riderDash.style.display = "block";
    return;
  }

  if (currentProfile.status !== "approved" && currentProfile.role !== "admin") {
    badge.textContent = "MENUNGGU PERSETUJUAN ADMIN";
    pendingNotice.style.display = "block";
    return;
  }

  badge.textContent = currentProfile.role === "admin" ? "👑 ADMIN & STUDIO FG" : "FOTOGRAFER RESMI";
  fgWorkspace.style.display = "block";
  fillProfileForm();
  loadMyCollections();

  if (currentProfile.role === "admin") {
    adminTab.style.display = "inline-block";
    loadAdminUsers();
  }
}

window.switchStudioTab = (tab) => {
  document.querySelectorAll(".studio-tab").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".studio-panel").forEach((p) => p.classList.remove("active"));
  document.getElementById("stab-" + tab)?.classList.add("active");
  document.getElementById("spanel-" + tab)?.classList.add("active");
  if (tab === "admin") loadAdminUsers();
  if (tab === "collections") loadMyCollections();
};

// Profile Management
function fillProfileForm() {
  if (!currentProfile) return;
  document.getElementById("profName").value = currentProfile.name || "";
  document.getElementById("profBio").value = currentProfile.bio || "";
  document.getElementById("profWa").value = currentProfile.wa || "";
  document.getElementById("profIg").value = currentProfile.ig || "";
  document.getElementById("profLinkTitle").value = currentProfile.linkTitle || "";
  document.getElementById("profLinkUrl").value = currentProfile.linkUrl || "";
  document.getElementById("editAvatarPreview").src = currentProfile.avatar || "app-icon.png";
  tempAvatarDataUrl = currentProfile.avatar || "app-icon.png";
}

window.handleAvatarChange = (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  compressImageToDataUrl(file, 300, 0.8).then((dataUrl) => {
    tempAvatarDataUrl = dataUrl;
    document.getElementById("editAvatarPreview").src = dataUrl;
  });
};

window.saveProfileSettings = async () => {
  if (!currentUser) return;
  const updated = {
    name: document.getElementById("profName").value.trim() || currentProfile.name,
    bio: document.getElementById("profBio").value.trim(),
    wa: document.getElementById("profWa").value.trim().replace(/[^0-9]/g, ""),
    ig: document.getElementById("profIg").value.trim().replace(/^@/, ""),
    linkTitle: document.getElementById("profLinkTitle").value.trim(),
    linkUrl: document.getElementById("profLinkUrl").value.trim(),
    avatar: tempAvatarDataUrl || "app-icon.png"
  };

  await updateDoc(doc(db, "users", currentUser.uid), updated);
  currentProfile = { ...currentProfile, ...updated };
  document.getElementById("dashUserName").textContent = currentProfile.name;
  alert("Profil & Bio berhasil disimpan!");
  loadPublicData();
};

// Admin Panel: Approve/Manage FG
async function loadAdminUsers() {
  const listEl = document.getElementById("adminUsersList");
  if (!listEl) return;
  listEl.innerHTML = "<p>Memuat daftar akun fotografer...</p>";

  const snap = await getDocs(collection(db, "users"));
  const fgs = [];
  snap.forEach((d) => {
    const u = d.data();
    if (u.role === "fg" || u.role === "admin") fgs.push(u);
  });

  if (!fgs.length) {
    listEl.innerHTML = "<p>Belum ada akun FG terdaftar.</p>";
    return;
  }

  listEl.innerHTML = fgs
    .map((u) => {
      const isSelf = u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
      const statusLabel = u.status === "approved" ? "✅ Disetujui" : u.status === "suspended" ? "⛔ Ditangguhkan" : "⏳ Menunggu";
      return `
        <div class="admin-user-card">
          <div>
            <strong>${escapeHtml(u.name || "Tanpa Nama")}</strong> (${escapeHtml(u.email)})<br/>
            <small>WA: ${escapeHtml(u.wa || "-")} • IG: @${escapeHtml(u.ig || "-")} • Status: <b>${statusLabel}</b></small>
          </div>
          <div class="admin-actions">
            ${
              isSelf
                ? `<span class="badge-admin">Super Admin</span>`
                : `
                  <button class="btn-sm" onclick="setFgStatus('${u.uid}', 'approved')">Setujui</button>
                  <button class="btn-outline" onclick="setFgStatus('${u.uid}', 'suspended')">Tangguhkan</button>
                  <button class="btn-danger-sm" onclick="deleteFgUser('${u.uid}')">Hapus</button>
                `
            }
          </div>
        </div>
      `;
    })
    .join("");
}

window.setFgStatus = async (uid, status) => {
  await updateDoc(doc(db, "users", uid), { status });
  loadAdminUsers();
  loadPublicData();
};

window.deleteFgUser = async (uid) => {
  if (!confirm("Hapus akun fotografer ini?")) return;
  await deleteDoc(doc(db, "users", uid));
  loadAdminUsers();
  loadPublicData();
};

// Collections & Sets Management (Pixieset Style)
window.openNewCollectionModal = () => {
  document.getElementById("newColModal").style.display = "flex";
};
window.closeNewCollectionModal = () => {
  document.getElementById("newColModal").style.display = "none";
};

window.createCollection = async () => {
  if (!currentUser || !currentProfile) return;
  const title = document.getElementById("colTitle").value.trim();
  const date = document.getElementById("colDate").value;
  const startTime = document.getElementById("colStartTime").value || "06:30";
  const endTime = document.getElementById("colEndTime").value || "09:30";
  const price = parseInt(document.getElementById("colPrice").value, 10) || 20000;

  if (!title || !date) {
    alert("Judul event dan tanggal pemotretan wajib diisi.");
    return;
  }
  if (price < 20000) {
    alert("Harga tebus foto Full HD minimal Rp 20.000.");
    return;
  }

  const colRef = doc(collection(db, "collections"));
  const defaultSetName = `Sesi ${startTime} - ${endTime} WIB`;
  const newCol = {
    id: colRef.id,
    ownerUid: currentUser.uid,
    ownerName: currentProfile.name,
    ownerWa: currentProfile.wa || "",
    ownerIg: currentProfile.ig || "",
    title,
    date,
    startTime,
    endTime,
    price,
    coverUrl: "banner-logo.png",
    sets: [{ name: defaultSetName, photos: [] }],
    createdAt: Date.now()
  };

  await setDoc(colRef, newCol);
  closeNewCollectionModal();
  document.getElementById("colTitle").value = "";
  await loadMyCollections();
  openCollectionEditor(colRef.id);
};

async function loadMyCollections() {
  if (!currentUser) return;
  const grid = document.getElementById("myCollectionsGrid");
  grid.innerHTML = "<p>Memuat album kamu...</p>";

  const q = query(collection(db, "collections"), where("ownerUid", "==", currentUser.uid));
  const snap = await getDocs(q);
  const items = [];
  snap.forEach((d) => items.push(d.data()));
  items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  if (!items.length) {
    grid.innerHTML = `<div class="empty-box">Belum ada album. Tap tombol <b>+ Buat Album Baru</b> untuk mulai mengunggah foto.</div>`;
    return;
  }

  grid.innerHTML = items
    .map((c) => {
      const totalPhotos = (c.sets || []).reduce((acc, s) => acc + (s.photos?.length || 0), 0);
      return `
        <div class="collection-card" onclick="openCollectionEditor('${c.id}')">
          <img src="${c.coverUrl || "banner-logo.png"}" alt="${escapeHtml(c.title)}" class="col-cover" />
          <div class="col-info">
            <h4>${escapeHtml(c.title)}</h4>
            <p>${escapeHtml(c.date)} • ${escapeHtml(c.startTime)} - ${escapeHtml(c.endTime)} WIB</p>
            <small>${(c.sets || []).length} Folder Jam • ${totalPhotos} Foto • Rp ${Number(c.price).toLocaleString("id-ID")}</small>
          </div>
        </div>
      `;
    })
    .join("");
}

window.openCollectionEditor = async (colId) => {
  const snap = await getDoc(doc(db, "collections", colId));
  if (!snap.exists()) return;
  const col = snap.data();

  activeEditorColId = colId;
  activeEditorSetIndex = col.sets && col.sets.length ? 0 : null;

  document.getElementById("collectionListView").style.display = "none";
  document.getElementById("collectionEditorView").style.display = "block";
  document.getElementById("editorColTitle").textContent = col.title;

  renderEditorSets(col);
};

window.closeCollectionEditor = () => {
  activeEditorColId = null;
  activeEditorSetIndex = null;
  document.getElementById("collectionEditorView").style.display = "none";
  document.getElementById("collectionListView").style.display = "block";
  loadMyCollections();
  loadPublicData();
};

function renderEditorSets(col) {
  const listEl = document.getElementById("editorSetList");
  const sets = col.sets || [];

  listEl.innerHTML = sets
    .map(
      (s, idx) => `
      <div class="set-item ${idx === activeEditorSetIndex ? "active" : ""}" onclick="selectEditorSet(${idx})">
        <span>📁 ${escapeHtml(s.name)}</span>
        <small>${(s.photos || []).length} foto</small>
      </div>
    `
    )
    .join("");

  const uploadBtn = document.getElementById("uploadTriggerBtn");
  const titleEl = document.getElementById("activeSetTitle");
  const photosGrid = document.getElementById("editorPhotosGrid");

  if (activeEditorSetIndex === null || !sets[activeEditorSetIndex]) {
    titleEl.textContent = "Pilih atau buat Folder Jam dulu";
    uploadBtn.style.display = "none";
    photosGrid.innerHTML = "";
    return;
  }

  const activeSet = sets[activeEditorSetIndex];
  titleEl.textContent = `📁 ${activeSet.name}`;
  uploadBtn.style.display = "inline-flex";

  const photos = activeSet.photos || [];
  if (!photos.length) {
    photosGrid.innerHTML = `<p class="muted-text">Belum ada foto di folder ini. Tap <b>+ Pilih & Upload Foto</b> di atas.</p>`;
    return;
  }

  photosGrid.innerHTML = photos
    .map(
      (p, pIdx) => `
      <div class="editor-photo-card">
        <img src="${p.url}" alt="Foto ${pIdx + 1}" />
        <div class="photo-card-actions">
          <button class="btn-xs" onclick="setAsCollectionCover('${p.url}')">Jadikan Sampul</button>
          <button class="btn-xs danger" onclick="deleteEditorPhoto(${pIdx})">Hapus</button>
        </div>
      </div>
    `
    )
    .join("");
}

window.selectEditorSet = async (idx) => {
  activeEditorSetIndex = idx;
  const snap = await getDoc(doc(db, "collections", activeEditorColId));
  if (snap.exists()) renderEditorSets(snap.data());
};

window.addNewSetPrompt = async () => {
  if (!activeEditorColId) return;
  const name = prompt("Masukkan nama Folder Jam (contoh: Sesi 08.00 - 09.00 WIB):");
  if (!name || !name.trim()) return;

  const colRef = doc(db, "collections", activeEditorColId);
  const snap = await getDoc(colRef);
  if (!snap.exists()) return;

  const col = snap.data();
  const sets = col.sets || [];
  sets.push({ name: name.trim(), photos: [] });
  await updateDoc(colRef, { sets });

  activeEditorSetIndex = sets.length - 1;
  renderEditorSets({ ...col, sets });
};

window.handlePhotoUpload = async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length || !activeEditorColId || activeEditorSetIndex === null) return;

  const statusEl = document.getElementById("uploadStatusText");
  statusEl.textContent = `Memproses ${files.length} foto...`;

  const colRef = doc(db, "collections", activeEditorColId);
  const snap = await getDoc(colRef);
  if (!snap.exists()) return;

  const col = snap.data();
  const sets = col.sets || [];
  const targetSet = sets[activeEditorSetIndex];
  if (!targetSet) return;

  let uploadedCount = 0;
  for (const file of files) {
    try {
      const dataUrl = await compressImageToDataUrl(file, 960, 0.72);
      targetSet.photos.push({
        id: "ph_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        name: file.name,
        url: dataUrl
      });
      uploadedCount++;
      statusEl.textContent = `Mengunggah ${uploadedCount} dari ${files.length} foto...`;
    } catch (_) {}
  }

  const newCover =
    (!col.coverUrl || col.coverUrl === "banner-logo.png") && targetSet.photos.length
      ? targetSet.photos[0].url
      : col.coverUrl;

  await updateDoc(colRef, { sets, coverUrl: newCover });
  statusEl.textContent = `Berhasil mengunggah ${uploadedCount} foto!`;
  e.target.value = "";
  renderEditorSets({ ...col, sets, coverUrl: newCover });
};

window.setAsCollectionCover = async (url) => {
  if (!activeEditorColId) return;
  await updateDoc(doc(db, "collections", activeEditorColId), { coverUrl: url });
  alert("Sampul album berhasil diperbarui!");
};

window.deleteEditorPhoto = async (photoIdx) => {
  if (!activeEditorColId || activeEditorSetIndex === null) return;
  const colRef = doc(db, "collections", activeEditorColId);
  const snap = await getDoc(colRef);
  if (!snap.exists()) return;

  const col = snap.data();
  col.sets[activeEditorSetIndex].photos.splice(photoIdx, 1);
  await updateDoc(colRef, { sets: col.sets });
  renderEditorSets(col);
};

window.deleteCurrentCollection = async () => {
  if (!activeEditorColId) return;
  if (!confirm("Hapus seluruh album ini beserta semua fotonya?")) return;
  await deleteDoc(doc(db, "collections", activeEditorColId));
  closeCollectionEditor();
};

// Public Data: Galleries & Photographers Directory
async function loadPublicData() {
  try {
    const [colSnap, userSnap] = await Promise.all([
      getDocs(collection(db, "collections")),
      getDocs(collection(db, "users"))
    ]);

    allPhotographers = [];
    userSnap.forEach((d) => {
      const u = d.data();
      if ((u.role === "fg" && u.status === "approved") || u.role === "admin") {
        allPhotographers.push(u);
      }
    });

    allCollections = [];
    colSnap.forEach((d) => allCollections.push(d.data()));
    allCollections.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    renderPublicCollections(allCollections);
    renderPhotographersDirectory(allPhotographers);
  } catch (err) {
    console.error(err);
  }
}

function renderPublicCollections(list) {
  const grid = document.getElementById("publicCollectionsGrid");
  if (!grid) return;

  if (!list.length) {
    grid.innerHTML = `<div class="empty-box">Belum ada album sesi yang dipublikasikan.</div>`;
    return;
  }

  grid.innerHTML = list
    .map((c) => {
      const totalPhotos = (c.sets || []).reduce((acc, s) => acc + (s.photos?.length || 0), 0);
      return `
        <div class="collection-card" onclick="openGalleryReader('${c.id}')">
          <img src="${c.coverUrl || "banner-logo.png"}" alt="${escapeHtml(c.title)}" class="col-cover" />
          <div class="col-info">
            <span class="fg-tag">by ${escapeHtml(c.ownerName || "FG PictRide")}</span>
            <h4>${escapeHtml(c.title)}</h4>
            <p>${escapeHtml(c.date)} • ${escapeHtml(c.startTime)} - ${escapeHtml(c.endTime)} WIB</p>
            <small>${totalPhotos} Foto • Tebus HD Rp ${Number(c.price || 20000).toLocaleString("id-ID")}</small>
          </div>
        </div>
      `;
    })
    .join("");
}

window.filterCollections = () => {
  const q = (document.getElementById("searchInput").value || "").toLowerCase();
  const filtered = allCollections.filter(
    (c) =>
      (c.title || "").toLowerCase().includes(q) ||
      (c.date || "").toLowerCase().includes(q) ||
      (c.ownerName || "").toLowerCase().includes(q)
  );
  renderPublicCollections(filtered);
};

// Photographers Directory & Individual FG Profile + Their Albums
function renderPhotographersDirectory(fgs) {
  const grid = document.getElementById("photographersGrid");
  if (!grid) return;

  if (!fgs.length) {
    grid.innerHTML = `<div class="empty-box">Belum ada fotografer aktif.</div>`;
    return;
  }

  grid.innerHTML = fgs
    .map((fg) => {
      const fgAlbumsCount = allCollections.filter((c) => c.ownerUid === fg.uid).length;
      return `
        <div class="fg-card" onclick="openFgPublicProfile('${fg.uid}')">
          <img src="${fg.avatar || "app-icon.png"}" alt="${escapeHtml(fg.name)}" class="fg-card-avatar" />
          <h3>${escapeHtml(fg.name)}</h3>
          <p class="fg-card-bio">${escapeHtml(fg.bio || "Fotografer resmi PictRide Indonesia")}</p>
          <div class="fg-card-meta">
            <span>📸 ${fgAlbumsCount} Album</span>
            ${fg.ig ? `<span>@${escapeHtml(fg.ig)}</span>` : ""}
          </div>
          <button class="btn-outline btn-full-sm">Lihat Profil &amp; Album</button>
        </div>
      `;
    })
    .join("");
}

window.openFgPublicProfile = (uid) => {
  const fg = allPhotographers.find((u) => u.uid === uid);
  if (!fg) return;

  document.getElementById("fgDirectoryListWrap").style.display = "none";
  const detailView = document.getElementById("fgPublicProfileView");
  detailView.style.display = "block";

  document.getElementById("fgDetailAvatar").src = fg.avatar || "app-icon.png";
  document.getElementById("fgDetailName").textContent = fg.name;
  document.getElementById("fgDetailBio").textContent = fg.bio || "Fotografer resmi komunitas PictRide Indonesia.";

  const links = [];
  if (fg.wa) {
    links.push(`<a href="https://wa.me/${escapeHtml(fg.wa)}" target="_blank" rel="noopener" class="btn-primary">WhatsApp FG</a>`);
  }
  if (fg.ig) {
    links.push(`<a href="https://instagram.com/${escapeHtml(fg.ig)}" target="_blank" rel="noopener" class="btn-outline">Instagram @${escapeHtml(fg.ig)}</a>`);
  }
  if (fg.linkUrl) {
    links.push(`<a href="${escapeHtml(fg.linkUrl)}" target="_blank" rel="noopener" class="btn-outline">${escapeHtml(fg.linkTitle || "Tautan Profil")}</a>`);
  }
  document.getElementById("fgDetailLinks").innerHTML = links.join("");

  const fgCols = allCollections.filter((c) => c.ownerUid === uid);
  const albumGrid = document.getElementById("fgDetailAlbumsGrid");
  if (!fgCols.length) {
    albumGrid.innerHTML = `<div class="empty-box">Fotografer ini belum mengunggah album sesi.</div>`;
  } else {
    albumGrid.innerHTML = fgCols
      .map((c) => {
        const totalPhotos = (c.sets || []).reduce((acc, s) => acc + (s.photos?.length || 0), 0);
        return `
          <div class="collection-card" onclick="openGalleryReader('${c.id}')">
            <img src="${c.coverUrl || "banner-logo.png"}" alt="${escapeHtml(c.title)}" class="col-cover" />
            <div class="col-info">
              <h4>${escapeHtml(c.title)}</h4>
              <p>${escapeHtml(c.date)} • ${escapeHtml(c.startTime)} - ${escapeHtml(c.endTime)} WIB</p>
              <small>${totalPhotos} Foto • Rp ${Number(c.price || 20000).toLocaleString("id-ID")}</small>
            </div>
          </div>
        `;
      })
      .join("");
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.closeFgPublicProfile = () => {
  document.getElementById("fgPublicProfileView").style.display = "none";
  document.getElementById("fgDirectoryListWrap").style.display = "block";
};

// Client Gallery Reader (Pixieset View)
window.openGalleryReader = (colId) => {
  const col = allCollections.find((c) => c.id === colId);
  if (!col) return;

  activeReaderCol = col;
  activeReaderSetIndex = 0;
  favoritePhotos = [];
  updateFavBadge();

  document.querySelectorAll(".view-section").forEach((el) => el.classList.remove("active"));
  document.getElementById("view-reader").classList.add("active");

  const hero = document.getElementById("readerHero");
  hero.style.backgroundImage = `url('${col.coverUrl || "banner-logo.png"}')`;
  document.getElementById("readerDateMeta").textContent = `${col.date} • ${col.startTime} - ${col.endTime} WIB`;
  document.getElementById("readerTitle").textContent = col.title;
  document.getElementById("readerFgName").textContent = `by ${col.ownerName || "FG PictRide"}`;
  document.getElementById("readerPriceBadge").textContent = `Full HD: Rp ${Number(col.price || 20000).toLocaleString("id-ID")} / foto`;

  renderReaderTabsAndPhotos();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

function renderReaderTabsAndPhotos() {
  if (!activeReaderCol) return;
  const sets = activeReaderCol.sets || [];
  const tabsEl = document.getElementById("readerSetTabs");

  tabsEl.innerHTML = sets
    .map(
      (s, idx) => `
      <button class="set-tab-btn ${idx === activeReaderSetIndex ? "active" : ""}" onclick="switchReaderSet(${idx})">
        ${escapeHtml(s.name)} (${(s.photos || []).length})
      </button>
    `
    )
    .join("");

  const photos = sets[activeReaderSetIndex]?.photos || [];
  const grid = document.getElementById("readerPhotosGrid");

  if (!photos.length) {
    grid.innerHTML = `<div class="empty-box">Belum ada foto di sesi jam ini.</div>`;
    return;
  }

  grid.innerHTML = photos
    .map((p, idx) => {
      const isFav = favoritePhotos.some((f) => f.id === p.id);
      return `
        <div class="masonry-item">
          <img src="${p.url}" alt="Foto ${idx + 1}" onclick="openLightbox(${idx})" loading="lazy" />
          <button class="fav-heart-btn ${isFav ? "liked" : ""}" onclick="toggleFavoritePhoto('${p.id}', '${escapeHtml(p.name || "Foto #" + (idx + 1))}', '${p.url}')">
            ${isFav ? "♥" : "♡"}
          </button>
        </div>
      `;
    })
    .join("");
}

window.switchReaderSet = (idx) => {
  activeReaderSetIndex = idx;
  renderReaderTabsAndPhotos();
};

// Favorites & Lightbox & WA Order
window.toggleFavoritePhoto = (id, name, url) => {
  const existingIdx = favoritePhotos.findIndex((f) => f.id === id);
  if (existingIdx >= 0) {
    favoritePhotos.splice(existingIdx, 1);
  } else {
    const setName = activeReaderCol?.sets?.[activeReaderSetIndex]?.name || "";
    favoritePhotos.push({ id, name, url, setName });
  }
  updateFavBadge();
  renderReaderTabsAndPhotos();
};

function updateFavBadge() {
  document.getElementById("favCountBadge").textContent = String(favoritePhotos.length);
}

window.openLightbox = (photoIdx) => {
  const set = activeReaderCol?.sets?.[activeReaderSetIndex];
  const photo = set?.photos?.[photoIdx];
  if (!photo) return;

  activeLightboxPhoto = { ...photo, index: photoIdx + 1, setName: set.name };
  document.getElementById("lightboxImg").src = photo.url;
  document.getElementById("lightboxCaption").textContent = `${set.name} • Foto #${photoIdx + 1} (${photo.name || ""})`;

  const isFav = favoritePhotos.some((f) => f.id === photo.id);
  document.getElementById("lightboxFavBtn").textContent = isFav ? "♥ Tersimpan" : "♡ Favorit";
  document.getElementById("lightboxModal").style.display = "flex";
};

window.closeLightbox = () => {
  document.getElementById("lightboxModal").style.display = "none";
};

window.toggleFavoriteFromLightbox = () => {
  if (!activeLightboxPhoto) return;
  toggleFavoritePhoto(activeLightboxPhoto.id, activeLightboxPhoto.name || `Foto #${activeLightboxPhoto.index}`, activeLightboxPhoto.url);
  const isFav = favoritePhotos.some((f) => f.id === activeLightboxPhoto.id);
  document.getElementById("lightboxFavBtn").textContent = isFav ? "♥ Tersimpan" : "♡ Favorit";
};

window.orderSinglePhotoWa = () => {
  if (!activeReaderCol || !activeLightboxPhoto) return;
  const wa = getFgWhatsapp(activeReaderCol);
  if (!wa) {
    alert("Fotografer belum mencantumkan nomor WhatsApp.");
    return;
  }
  const price = Number(activeReaderCol.price || 20000).toLocaleString("id-ID");
  const text = `Halo ${activeReaderCol.ownerName}, saya ingin tebus file Full HD dari PictRide:%0A- Event: ${activeReaderCol.title} (${activeReaderCol.date})%0A- Sesi: ${activeLightboxPhoto.setName}%0A- Foto: #${activeLightboxPhoto.index} (${activeLightboxPhoto.name || ""})%0A- Harga: Rp ${price}`;
  window.open(`https://wa.me/${wa}?text=${text}`, "_blank");
};

window.openSelectionModal = () => {
  const listEl = document.getElementById("selectionListContainer");
  const totalEl = document.getElementById("selectionTotalText");
  const unitPrice = Number(activeReaderCol?.price || 20000);

  if (!favoritePhotos.length) {
    listEl.innerHTML = "<p>Belum ada foto yang ditandai favorit (♡).</p>";
    totalEl.textContent = "Total Estimasi: Rp 0";
  } else {
    listEl.innerHTML = favoritePhotos
      .map(
        (f, i) => `
        <div class="selection-row">
          <img src="${f.url}" alt="Fav" />
          <div>
            <strong>${escapeHtml(f.name)}</strong><br/>
            <small>${escapeHtml(f.setName)}</small>
          </div>
          <button class="btn-xs danger" onclick="removeFavoriteItem(${i})">Hapus</button>
        </div>
      `
      )
      .join("");
    const total = favoritePhotos.length * unitPrice;
    totalEl.textContent = `Total Estimasi (${favoritePhotos.length} foto): Rp ${total.toLocaleString("id-ID")}`;
  }
  document.getElementById("selectionModal").style.display = "flex";
};

window.removeFavoriteItem = (idx) => {
  favoritePhotos.splice(idx, 1);
  updateFavBadge();
  renderReaderTabsAndPhotos();
  openSelectionModal();
};

window.closeSelectionModal = () => {
  document.getElementById("selectionModal").style.display = "none";
};

window.sendFavoritesToWa = () => {
  if (!activeReaderCol || !favoritePhotos.length) return;
  const wa = getFgWhatsapp(activeReaderCol);
  if (!wa) {
    alert("Fotografer belum mencantumkan nomor WhatsApp.");
    return;
  }
  const unitPrice = Number(activeReaderCol.price || 20000);
  const total = (favoritePhotos.length * unitPrice).toLocaleString("id-ID");
  const itemsText = favoritePhotos.map((f, i) => `${i + 1}. ${f.name} (${f.setName})`).join("%0A");
  const text = `Halo ${activeReaderCol.ownerName}, saya ingin tebus ${favoritePhotos.length} foto Full HD dari PictRide:%0A- Event: ${activeReaderCol.title} (${activeReaderCol.date})%0A%0ADaftar Foto:%0A${itemsText}%0A%0AEstimasi Total: Rp ${total}`;
  window.open(`https://wa.me/${wa}?text=${text}`, "_blank");
};

function getFgWhatsapp(col) {
  if (col.ownerWa) return col.ownerWa.replace(/[^0-9]/g, "");
  const fg = allPhotographers.find((u) => u.uid === col.ownerUid);
  return fg?.wa ? fg.wa.replace(/[^0-9]/g, "") : "";
}

// Utilities
function compressImageToDataUrl(file, maxWidth = 960, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Initial load
loadPublicData();
