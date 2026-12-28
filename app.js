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
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDtduDxa15nawfR160l-yOoGsubScTUn-c",
  authDomain: "pictride.firebaseapp.com",
  projectId: "pictride",
  storageBucket: "pictride.firebasestorage.app",
  messagingSenderId: "620601586613",
  appId: "1:620601586613:web:9cf6d0a7ada84f6c515ffc",
  measurementId: "G-0R1JYFNN2T"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

const ADMIN_EMAIL = "cakraproject.cp23@gmail.com";

let currentUser = null;
let currentProfile = null;
let selectedAuthRole = "fg";
let isRegisterMode = false;

let allCollections = [];
let allPhotographers = [];
let activeReaderCol = null;
let activeReaderSet = "ALL";
let favoritePhotos = new Map();
let lightboxPhoto = null;

let activeEditCol = null;
let activeEditSetName = "";
let pendingAvatarBase64 = "";

// UI Navigation
window.navTo = function (viewName) {
  ["galleries", "reader", "photographers", "about", "studio"].forEach((v) => {
    const el = document.getElementById("view-" + v);
    if (el) el.classList.add("hidden");
    const tab = document.getElementById("tab-" + v);
    if (tab) tab.classList.remove("active");
  });

  const target = document.getElementById("view-" + viewName);
  if (target) target.classList.remove("hidden");
  const activeTab = document.getElementById("tab-" + viewName);
  if (activeTab) activeTab.classList.add("active");

  if (viewName === "galleries") loadPublicData();
  if (viewName === "photographers") loadPublicData();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.toggleTheme = function () {
  document.body.classList.toggle("theme-light");
  localStorage.setItem("pictride_theme", document.body.classList.contains("theme-light") ? "light" : "dark");
};

if (localStorage.getItem("pictride_theme") === "light") {
  document.body.classList.add("theme-light");
}

// Auth UI Toggles
window.selectAuthRole = function (role) {
  selectedAuthRole = role;
  document.getElementById("role-fg-btn").className = role === "fg" ? "btn btn-primary" : "btn";
  document.getElementById("role-rider-btn").className = role === "rider" ? "btn btn-primary" : "btn";
  document.getElementById("label-brand-name").textContent = role === "fg" ? "Nama Brand / Studio FG" : "Nama Lengkap Riders";
  document.getElementById("group-wa").classList.toggle("hidden", role !== "fg");
  document.getElementById("group-ig").classList.toggle("hidden", role !== "fg");
};

window.toggleAuthMode = function () {
  isRegisterMode = !isRegisterMode;
  document.getElementById("register-extra-fields").classList.toggle("hidden", !isRegisterMode);
  document.getElementById("btn-email-submit").textContent = isRegisterMode ? "Create Account" : "Sign In";
  document.getElementById("auth-toggle-text").textContent = isRegisterMode ? "Sudah punya akun?" : "Belum punya akun?";
  document.getElementById("auth-toggle-link").textContent = isRegisterMode ? "Sign In" : "Daftar Sekarang";
  showAuthFeedback("", false);
};

function showAuthFeedback(msg, isOk = false) {
  const box = document.getElementById("auth-feedback");
  if (!msg) {
    box.classList.add("hidden");
    return;
  }
  box.textContent = msg;
  box.className = isOk ? "alert-msg ok" : "alert-msg";
  box.classList.remove("hidden");
}

function normalizeWA(raw) {
  let num = (raw || "").replace(/[^0-9]/g, "");
  if (num.startsWith("0")) num = "62" + num.slice(1);
  return num;
}

// Google Sign-In
window.loginWithGoogle = async function () {
  showAuthFeedback("Membuka jendela login Google...", true);
  try {
    const res = await signInWithPopup(auth, googleProvider);
    const user = res.user;
    const isAdmin = (user.email || "").toLowerCase() === ADMIN_EMAIL;
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const profileData = {
        uid: user.uid,
        email: user.email,
        role: isAdmin ? "admin" : selectedAuthRole,
        status: isAdmin || selectedAuthRole === "rider" ? "approved" : "pending",
        brand: isAdmin ? "PictRide Official (Admin)" : (user.displayName || "Fotografer PictRide"),
        wa: "",
        ig: "",
        bio: "",
        linkTitle: "",
        linkUrl: "",
        avatar: user.photoURL || "app-icon.png",
        needsFgSetup: !isAdmin && selectedAuthRole === "fg",
        createdAt: serverTimestamp()
      };
      await setDoc(userRef, profileData);
    } else if (isAdmin) {
      await setDoc(userRef, { role: "admin", status: "approved" }, { merge: true });
    }
    showAuthFeedback("", false);
  } catch (err) {
    showAuthFeedback("Gagal login Google: " + (err.message || err.code));
  }
};

// Email & Password Auth
window.submitEmailAuth = async function () {
  const email = document.getElementById("auth-email").value.trim();
  const pass = document.getElementById("auth-pass").value;

  if (!email || !pass) {
    showAuthFeedback("Harap isi email dan password.");
    return;
  }

  const btn = document.getElementById("btn-email-submit");
  btn.disabled = true;
  btn.textContent = "Memproses...";
  showAuthFeedback("", false);

  try {
    const isAdmin = email.toLowerCase() === ADMIN_EMAIL;
    if (isRegisterMode) {
      const brand = document.getElementById("auth-brand").value.trim();
      const wa = normalizeWA(document.getElementById("auth-wa").value);
      const ig = document.getElementById("auth-ig").value.trim().replace(/^@/, "");

      if (!brand) {
        throw new Error(selectedAuthRole === "fg" ? "Nama Brand / Studio FG wajib diisi." : "Nama lengkap wajib diisi.");
      }
      if (selectedAuthRole === "fg" && !isAdmin && !wa) {
        throw new Error("Nomor WhatsApp wajib diisi untuk akun Fotografer.");
      }

      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await setDoc(doc(db, "users", cred.user.uid), {
        uid: cred.user.uid,
        email: cred.user.email,
        role: isAdmin ? "admin" : selectedAuthRole,
        status: isAdmin || selectedAuthRole === "rider" ? "approved" : "pending",
        brand,
        wa,
        ig,
        bio: "",
        linkTitle: "",
        linkUrl: "",
        avatar: "app-icon.png",
        needsFgSetup: false,
        createdAt: serverTimestamp()
      });
    } else {
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      if (isAdmin) {
        await setDoc(doc(db, "users", cred.user.uid), {
          uid: cred.user.uid,
          email: cred.user.email,
          role: "admin",
          status: "approved"
        }, { merge: true });
      }
    }
  } catch (err) {
    showAuthFeedback("Error: " + (err.message || err.code));
  } finally {
    btn.disabled = false;
    btn.textContent = isRegisterMode ? "Create Account" : "Sign In";
  }
};

window.logoutUser = async function () {
  await signOut(auth);
};

// Auth State Listener
onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  const authPanel = document.getElementById("auth-panel");
  const wsPanel = document.getElementById("workspace-panel");
  const tabStudio = document.getElementById("tab-studio");

  if (!user) {
    currentProfile = null;
    authPanel.classList.remove("hidden");
    wsPanel.classList.add("hidden");
    tabStudio.textContent = "Studio / Login";
    return;
  }

  authPanel.classList.add("hidden");
  wsPanel.classList.remove("hidden");
  tabStudio.textContent = "My Studio";

  const isAdmin = (user.email || "").toLowerCase() === ADMIN_EMAIL;
  const userRef = doc(db, "users", user.uid);
  let snap = await getDoc(userRef);

  if (!snap.exists()) {
    const fallback = {
      uid: user.uid,
      email: user.email,
      role: isAdmin ? "admin" : "rider",
      status: "approved",
      brand: isAdmin ? "PictRide Official (Admin)" : (user.displayName || user.email.split("@")[0]),
      wa: "",
      ig: "",
      bio: "",
      linkTitle: "",
      linkUrl: "",
      avatar: user.photoURL || "app-icon.png",
      needsFgSetup: false,
      createdAt: serverTimestamp()
    };
    await setDoc(userRef, fallback);
    currentProfile = fallback;
  } else {
    currentProfile = snap.data();
    if (isAdmin && (currentProfile.role !== "admin" || currentProfile.status !== "approved")) {
      currentProfile.role = "admin";
      currentProfile.status = "approved";
      await updateDoc(userRef, { role: "admin", status: "approved" });
    }
  }

  renderWorkspaceState();
});

function renderWorkspaceState() {
  document.getElementById("ws-name").textContent = currentProfile.brand || currentUser.email;
  document.getElementById("ws-email").textContent = currentUser.email;
  document.getElementById("ws-avatar").src = currentProfile.avatar || "app-icon.png";

  const badge = document.getElementById("ws-badge");
  const pendingNotice = document.getElementById("pending-notice");
  const riderNotice = document.getElementById("rider-notice");
  const googleSetup = document.getElementById("google-fg-setup");
  const studioMain = document.getElementById("studio-main-area");
  const adminTab = document.getElementById("st-tab-admin");

  pendingNotice.classList.add("hidden");
  riderNotice.classList.add("hidden");
  googleSetup.classList.add("hidden");
  studioMain.classList.add("hidden");
  adminTab.classList.add("hidden");

  if (currentProfile.role === "admin") {
    badge.textContent = "SUPER ADMIN";
    badge.className = "status-pill status-admin";
    studioMain.classList.remove("hidden");
    adminTab.classList.remove("hidden");
    fillProfileForm();
    loadMyCollections();
    loadAdminFgList();
  } else if (currentProfile.role === "rider") {
    badge.textContent = "RIDERS";
    badge.className = "status-pill status-approved";
    riderNotice.classList.remove("hidden");
  } else if (currentProfile.needsFgSetup) {
    badge.textContent = "LENGKAPI PROFIL";
    badge.className = "status-pill status-pending";
    document.getElementById("setup-brand").value = currentProfile.brand || "";
    googleSetup.classList.remove("hidden");
  } else if (currentProfile.status !== "approved") {
    badge.textContent = "PENDING APPROVAL";
    badge.className = "status-pill status-pending";
    pendingNotice.classList.remove("hidden");
  } else {
    badge.textContent = "VERIFIED FG";
    badge.className = "status-pill status-approved";
    studioMain.classList.remove("hidden");
    fillProfileForm();
    loadMyCollections();
  }
}

window.saveGoogleFgSetup = async function () {
  const brand = document.getElementById("setup-brand").value.trim();
  const wa = normalizeWA(document.getElementById("setup-wa").value);
  const ig = document.getElementById("setup-ig").value.trim().replace(/^@/, "");
  if (!brand || !wa) {
    alert("Nama Brand dan Nomor WhatsApp wajib diisi.");
    return;
  }
  await updateDoc(doc(db, "users", currentUser.uid), {
    brand,
    wa,
    ig,
    needsFgSetup: false,
    status: "pending"
  });
  currentProfile = { ...currentProfile, brand, wa, ig, needsFgSetup: false, status: "pending" };
  renderWorkspaceState();
};

// Studio Sub-Tabs
window.switchStudioTab = function (tabName) {
  ["collections", "profile", "admin"].forEach((t) => {
    document.getElementById("st-view-" + t).classList.toggle("hidden", t !== tabName);
    document.getElementById("st-tab-" + t).classList.toggle("active", t === tabName);
  });
  if (tabName === "collections") loadMyCollections();
  if (tabName === "admin") loadAdminFgList();
};

// Image Compression Helper (No Watermark Added)
function compressImageFile(file, maxWidth = 1280, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Profile Settings
function fillProfileForm() {
  document.getElementById("prof-brand").value = currentProfile.brand || "";
  document.getElementById("prof-wa").value = currentProfile.wa || "";
  document.getElementById("prof-ig").value = currentProfile.ig || "";
  document.getElementById("prof-bio").value = currentProfile.bio || "";
  document.getElementById("prof-link-title").value = currentProfile.linkTitle || "";
  document.getElementById("prof-link-url").value = currentProfile.linkUrl || "";
  pendingAvatarBase64 = "";
}

window.previewProfileAvatar = async function (event) {
  const file = event.target.files[0];
  if (!file) return;
  pendingAvatarBase64 = await compressImageFile(file, 300, 0.8);
  document.getElementById("ws-avatar").src = pendingAvatarBase64;
};

window.saveProfileSettings = async function () {
  const brand = document.getElementById("prof-brand").value.trim();
  const wa = normalizeWA(document.getElementById("prof-wa").value);
  const ig = document.getElementById("prof-ig").value.trim().replace(/^@/, "");
  const bio = document.getElementById("prof-bio").value.trim();
  const linkTitle = document.getElementById("prof-link-title").value.trim();
  const linkUrl = document.getElementById("prof-link-url").value.trim();

  if (!brand) {
    alert("Nama Brand tidak boleh kosong.");
    return;
  }

  const updates = { brand, wa, ig, bio, linkTitle, linkUrl };
  if (pendingAvatarBase64) updates.avatar = pendingAvatarBase64;

  await setDoc(doc(db, "users", currentUser.uid), updates, { merge: true });
  currentProfile = { ...currentProfile, ...updates };
  document.getElementById("ws-name").textContent = brand;

  const fb = document.getElementById("prof-feedback");
  fb.textContent = "Profil, bio, dan tautan berhasil disimpan!";
  fb.classList.remove("hidden");
  setTimeout(() => fb.classList.add("hidden"), 3500);
};

// Collections Management (Pixieset Style)
window.openNewCollectionModal = function () {
  document.getElementById("new-col-date").valueAsDate = new Date();
  document.getElementById("modal-new-col").classList.remove("hidden");
};

window.closeNewCollectionModal = function () {
  document.getElementById("modal-new-col").classList.add("hidden");
};

window.createCollection = async function () {
  const title = document.getElementById("new-col-title").value.trim();
  const date = document.getElementById("new-col-date").value;
  const startTime = document.getElementById("new-col-start").value;
  const endTime = document.getElementById("new-col-end").value;
  const price = parseInt(document.getElementById("new-col-price").value, 10) || 0;
  const firstSet = document.getElementById("new-col-first-set").value.trim() || "Sesi Utama";

  if (!title || !date) {
    alert("Judul event dan tanggal wajib diisi.");
    return;
  }
  if (price < 20000) {
    alert("Harga tebus foto Full HD minimal Rp 20.000 per foto.");
    return;
  }

  const colData = {
    fgUid: currentUser.uid,
    fgBrand: currentProfile.brand || "Fotografer PictRide",
    fgWa: currentProfile.wa || "",
    fgIg: currentProfile.ig || "",
    title,
    date,
    startTime,
    endTime,
    price,
    coverUrl: "",
    sets: [firstSet],
    createdAt: Date.now()
  };

  const docRef = await addDoc(collection(db, "collections"), colData);
  closeNewCollectionModal();
  await loadMyCollections();
  openCollectionEditor(docRef.id);
};

async function loadMyCollections() {
  const grid = document.getElementById("my-collections-grid");
  grid.innerHTML = "<p style='color:var(--muted)'>Memuat collections...</p>";

  const q = currentProfile.role === "admin"
    ? query(collection(db, "collections"))
    : query(collection(db, "collections"), where("fgUid", "==", currentUser.uid));

  const snap = await getDocs(q);
  const items = [];
  snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
  items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  if (!items.length) {
    grid.innerHTML = "<div class='card'><p style='color:var(--muted)'>Belum ada Collection. Klik <strong>+ New Collection</strong> untuk mulai mengunggah foto.</p></div>";
    return;
  }

  grid.innerHTML = items.map((c) => `
    <div class="col-card">
      <div class="col-cover-wrap" onclick="openCollectionEditor('${c.id}')">
        ${c.coverUrl ? `<img src="${c.coverUrl}" alt="${escapeHtml(c.title)}" />` : `<div class="col-cover-fallback">📷 Belum Ada Sampul<br><small>Klik untuk upload foto</small></div>`}
        <span class="col-badge-price">Rp ${Number(c.price || 20000).toLocaleString("id-ID")}/foto</span>
      </div>
      <div class="col-body">
        <div class="col-title" onclick="openCollectionEditor('${c.id}')">${escapeHtml(c.title)}</div>
        <div class="col-meta">
          <span>📅 ${escapeHtml(c.date)} • ⏰ ${escapeHtml(c.startTime || "")} - ${escapeHtml(c.endTime || "")} WIB</span>
          <span>📁 ${(c.sets || []).length} Sets • Oleh ${escapeHtml(c.fgBrand)}</span>
        </div>
        <div style="margin-top:8px;">
          <button class="btn btn-primary btn-sm" style="width:100%;" onclick="openCollectionEditor('${c.id}')">Kelola Sets &amp; Upload Foto</button>
        </div>
      </div>
    </div>
  `).join("");
}

window.openCollectionEditor = async function (colId) {
  const snap = await getDoc(doc(db, "collections", colId));
  if (!snap.exists()) return;
  activeEditCol = { id: snap.id, ...snap.data() };
  if (!activeEditCol.sets || !activeEditCol.sets.length) {
    activeEditCol.sets = ["Sesi Utama"];
  }
  activeEditSetName = activeEditCol.sets[0];

  document.getElementById("collections-list-view").classList.add("hidden");
  document.getElementById("collection-editor-view").classList.remove("hidden");

  document.getElementById("ed-col-title").textContent = activeEditCol.title;
  document.getElementById("ed-col-meta").textContent = `📅 ${activeEditCol.date} • ⏰ ${activeEditCol.startTime} - ${activeEditCol.endTime} WIB • Rp ${Number(activeEditCol.price).toLocaleString("id-ID")}/foto`;

  renderEditorSets();
  await loadEditorSetPhotos();
};

window.closeCollectionEditor = function () {
  activeEditCol = null;
  document.getElementById("collection-editor-view").classList.add("hidden");
  document.getElementById("collections-list-view").classList.remove("hidden");
  loadMyCollections();
};

function renderEditorSets() {
  const list = document.getElementById("ed-sets-list");
  list.innerHTML = activeEditCol.sets.map((s) => `
    <button class="set-item-btn ${s === activeEditSetName ? "active" : ""}" onclick="selectEditorSet('${escapeAttr(s)}')">
      <span>📁 ${escapeHtml(s)}</span>
    </button>
  `).join("");
  document.getElementById("ed-active-set-name").textContent = "📁 " + activeEditSetName;
}

window.selectEditorSet = async function (setName) {
  activeEditSetName = setName;
  renderEditorSets();
  await loadEditorSetPhotos();
};

window.addNewSetPrompt = async function () {
  const name = prompt("Masukkan nama Sub-Folder Jam baru (contoh: Sesi 08.00 - 09.00 WIB):");
  if (!name || !name.trim()) return;
  const cleanName = name.trim();
  if (!activeEditCol.sets.includes(cleanName)) {
    activeEditCol.sets.push(cleanName);
    await updateDoc(doc(db, "collections", activeEditCol.id), { sets: activeEditCol.sets });
  }
  activeEditSetName = cleanName;
  renderEditorSets();
  await loadEditorSetPhotos();
};

// Multi-Photo Upload into Active Set (Chunked safely in Firestore without extra watermark)
window.handleSetPhotoUpload = async function (event) {
  const files = Array.from(event.target.files || []);
  if (!files.length || !activeEditCol) return;

  const prog = document.getElementById("ed-upload-progress");
  const btn = document.getElementById("btn-add-photos");
  btn.disabled = true;
  prog.classList.remove("hidden");

  let firstUploadedUrl = "";

  try {
    for (let i = 0; i < files.length; i++) {
      prog.textContent = `Mengunggah foto ${i + 1} dari ${files.length} ke "${activeEditSetName}"...`;
      const dataUrl = await compressImageFile(files[i], 1200, 0.76);
      if (!firstUploadedUrl) firstUploadedUrl = dataUrl;

      await addDoc(collection(db, "collection_photos"), {
        collectionId: activeEditCol.id,
        fgUid: activeEditCol.fgUid,
        setName: activeEditSetName,
        fileName: files[i].name.replace(/\.[^/.]+$/, ""),
        imageUrl: dataUrl,
        createdAt: Date.now() + i
      });
    }

    if (!activeEditCol.coverUrl && firstUploadedUrl) {
      activeEditCol.coverUrl = firstUploadedUrl;
      await updateDoc(doc(db, "collections", activeEditCol.id), { coverUrl: firstUploadedUrl });
    }

    prog.textContent = `Berhasil mengunggah ${files.length} foto!`;
    setTimeout(() => prog.classList.add("hidden"), 3000);
    await loadEditorSetPhotos();
  } catch (err) {
    alert("Terjadi kesalahan saat upload: " + err.message);
    prog.classList.add("hidden");
  } finally {
    btn.disabled = false;
    event.target.value = "";
  }
};

async function loadEditorSetPhotos() {
  const grid = document.getElementById("ed-photos-grid");
  grid.innerHTML = "<p style='color:var(--muted)'>Memuat foto...</p>";

  const q = query(
    collection(db, "collection_photos"),
    where("collectionId", "==", activeEditCol.id),
    where("setName", "==", activeEditSetName)
  );
  const snap = await getDocs(q);
  const photos = [];
  snap.forEach((d) => photos.push({ id: d.id, ...d.data() }));
  photos.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  document.getElementById("ed-active-set-count").textContent = `${photos.length} foto di set ini`;

  if (!photos.length) {
    grid.innerHTML = "<p style='color:var(--muted);grid-column:1/-1;'>Belum ada foto di folder jam ini. Klik <strong>+ Add Photos</strong> untuk memilih banyak foto dari galeri HP.</p>";
    return;
  }

  grid.innerHTML = photos.map((p) => `
    <div class="photo-tile">
      <img src="${p.imageUrl}" alt="${escapeHtml(p.fileName)}" />
      <div class="photo-actions-overlay">
        <button class="fav-btn" onclick="setCollectionCover('${p.id}')">⭐ Sampul</button>
        <button class="fav-btn" style="background:rgba(225,29,72,0.85);" onclick="deleteSinglePhoto('${p.id}')">Hapus</button>
      </div>
    </div>
  `).join("");
}

window.setCollectionCover = async function (photoId) {
  const pSnap = await getDoc(doc(db, "collection_photos", photoId));
  if (!pSnap.exists()) return;
  const url = pSnap.data().imageUrl;
  activeEditCol.coverUrl = url;
  await updateDoc(doc(db, "collections", activeEditCol.id), { coverUrl: url });
  alert("Foto berhasil dijadikan sampul utama Collection!");
};

window.deleteSinglePhoto = async function (photoId) {
  if (!confirm("Hapus foto ini dari set?")) return;
  await deleteDoc(doc(db, "collection_photos", photoId));
  await loadEditorSetPhotos();
};

window.deleteCurrentCollection = async function () {
  if (!activeEditCol || !confirm("Hapus seluruh Collection ini beserta fotonya?")) return;
  const q = query(collection(db, "collection_photos"), where("collectionId", "==", activeEditCol.id));
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    await deleteDoc(doc(db, "collection_photos", d.id));
  }
  await deleteDoc(doc(db, "collections", activeEditCol.id));
  closeCollectionEditor();
};

window.previewCurrentCollection = function () {
  if (activeEditCol) openPublicReader(activeEditCol.id);
};

// Admin Panel (Super Admin Only)
async function loadAdminFgList() {
  if (currentProfile?.role !== "admin") return;
  const grid = document.getElementById("admin-fg-list");
  grid.innerHTML = "<p style='color:var(--muted)'>Memuat daftar akun FG...</p>";

  const snap = await getDocs(collection(db, "users"));
  const fgs = [];
  snap.forEach((d) => {
    const data = d.data();
    if (data.role === "fg" || data.role === "admin") {
      fgs.push({ id: d.id, ...data });
    }
  });

  grid.innerHTML = fgs.map((fg) => `
    <div class="fg-card">
      <div class="fg-header">
        <img src="${fg.avatar || "app-icon.png"}" class="fg-avatar" alt="Avatar" />
        <div>
          <strong>${escapeHtml(fg.brand || fg.email)}</strong>
          <div style="font-size:0.8rem;color:var(--muted);">${escapeHtml(fg.email)}</div>
          <span class="status-pill ${fg.role === "admin" ? "status-admin" : (fg.status === "approved" ? "status-approved" : "status-pending")}">
            ${fg.role === "admin" ? "SUPER ADMIN" : (fg.status || "pending")}
          </span>
        </div>
      </div>
      <div style="font-size:0.82rem;color:var(--muted);">
        WA: ${escapeHtml(fg.wa || "-")} • IG: ${fg.ig ? "@" + escapeHtml(fg.ig) : "-"}
      </div>
      ${fg.role !== "admin" ? `
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          ${fg.status !== "approved"
            ? `<button class="btn btn-sm btn-success" onclick="updateFgStatus('${fg.id}', 'approved')">✓ Setujui Akun</button>`
            : `<button class="btn btn-sm btn-danger" onclick="updateFgStatus('${fg.id}', 'pending')">Tangguhkan</button>`}
          <button class="btn btn-sm btn-danger" onclick="deleteFgAccount('${fg.id}')">Hapus Akun</button>
        </div>
      ` : ""}
    </div>
  `).join("");
}

window.updateFgStatus = async function (uid, newStatus) {
  await updateDoc(doc(db, "users", uid), { status: newStatus });
  loadAdminFgList();
};

window.deleteFgAccount = async function (uid) {
  if (!confirm("Hapus permanen akun fotografer ini?")) return;
  await deleteDoc(doc(db, "users", uid));
  loadAdminFgList();
};

// Public Galleries & Photographers Loader
async function loadPublicData() {
  const [colSnap, userSnap] = await Promise.all([
    getDocs(collection(db, "collections")),
    getDocs(collection(db, "users"))
  ]);

  const userMap = {};
  allPhotographers = [];
  userSnap.forEach((d) => {
    const u = { id: d.id, ...d.data() };
    userMap[d.id] = u;
    if ((u.role === "fg" && u.status === "approved") || u.role === "admin") {
      allPhotographers.push(u);
    }
  });

  allCollections = [];
  colSnap.forEach((d) => {
    const c = { id: d.id, ...d.data() };
    c.fgProfile = userMap[c.fgUid] || { brand: c.fgBrand, wa: c.fgWa, ig: c.fgIg, avatar: "app-icon.png" };
    allCollections.push(c);
  });
  allCollections.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  renderPublicCollections();
  renderPhotographersDirectory();
}

window.renderPublicCollections = function () {
  const qSession = (document.getElementById("search-session")?.value || "").toLowerCase().trim();
  const qFg = (document.getElementById("search-fg")?.value || "").toLowerCase().trim();
  const grid = document.getElementById("public-collections-grid");
  const counter = document.getElementById("gallery-count");

  const filtered = allCollections.filter((c) => {
    const matchSession = !qSession || `${c.title} ${c.date}`.toLowerCase().includes(qSession);
    const fgName = (c.fgProfile?.brand || c.fgBrand || "").toLowerCase();
    const matchFg = !qFg || fgName.includes(qFg);
    return matchSession && matchFg;
  });

  counter.textContent = `${filtered.length} Galleries Tersedia`;

  if (!filtered.length) {
    grid.innerHTML = "<div class='card' style='grid-column:1/-1;text-align:center;color:var(--muted);'>Belum ada sesi galeri yang cocok dengan pencarian.</div>";
    return;
  }

  grid.innerHTML = filtered.map((c) => {
    const fg = c.fgProfile || {};
    return `
      <div class="col-card">
        <div class="col-cover-wrap" onclick="openPublicReader('${c.id}')">
          ${c.coverUrl ? `<img src="${c.coverUrl}" alt="${escapeHtml(c.title)}" />` : `<div class="col-cover-fallback">📷 PICTRIDE GALLERY<br><small>${escapeHtml(c.title)}</small></div>`}
          <span class="col-badge-price">Rp ${Number(c.price || 20000).toLocaleString("id-ID")}/foto</span>
        </div>
        <div class="col-body">
          <div class="col-title" onclick="openPublicReader('${c.id}')">${escapeHtml(c.title)}</div>
          <div class="col-meta">
            <span>📅 ${escapeHtml(c.date)} • ⏰ ${escapeHtml(c.startTime || "")} - ${escapeHtml(c.endTime || "")} WIB</span>
            <span>📁 ${(c.sets || []).length} Sub-Folder Jam</span>
          </div>
          <div class="col-fg-row">
            <div class="fg-mini">
              <img src="${fg.avatar || "app-icon.png"}" alt="FG" />
              <span>${escapeHtml(fg.brand || c.fgBrand)}</span>
            </div>
            <button class="btn btn-primary btn-sm" onclick="openPublicReader('${c.id}')">Buka Galeri</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
};

function renderPhotographersDirectory() {
  const grid = document.getElementById("photographers-grid");
  if (!grid) return;

  if (!allPhotographers.length) {
    grid.innerHTML = "<div class='card'><p style='color:var(--muted)'>Belum ada fotografer terdaftar.</p></div>";
    return;
  }

  grid.innerHTML = allPhotographers.map((fg) => {
    const waNum = normalizeWA(fg.wa);
    return `
      <div class="fg-card">
        <div class="fg-header">
          <img src="${fg.avatar || "app-icon.png"}" class="fg-avatar" alt="${escapeHtml(fg.brand)}" />
          <div>
            <strong style="font-size:1.05rem;">${escapeHtml(fg.brand)}</strong>
            <div style="font-size:0.8rem;color:var(--muted);">${fg.role === "admin" ? "Official Founder & FG" : "Verified Photographer"}</div>
          </div>
        </div>
        <p class="fg-bio">${escapeHtml(fg.bio || "Fotografer otomotif & dokumentasi sunmori di PictRide Indonesia.")}</p>
        <div class="fg-links">
          <button class="btn btn-primary btn-sm" onclick="filterGalleryByFg('${escapeAttr(fg.brand)}')">Lihat Galeri</button>
          ${waNum ? `<a class="btn btn-sm" href="https://wa.me/${waNum}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
          ${fg.ig ? `<a class="btn btn-sm" href="https://instagram.com/${encodeURIComponent(fg.ig)}" target="_blank" rel="noopener">@${escapeHtml(fg.ig)}</a>` : ""}
          ${fg.linkUrl ? `<a class="btn btn-sm" href="${escapeAttr(fg.linkUrl)}" target="_blank" rel="noopener">🔗 ${escapeHtml(fg.linkTitle || "Tautan")}</a>` : ""}
        </div>
      </div>
    `;
  }).join("");
}

window.filterGalleryByFg = function (fgBrand) {
  navTo("galleries");
  const inp = document.getElementById("search-fg");
  if (inp) {
    inp.value = fgBrand;
    renderPublicCollections();
  }
};

// Pixieset Full-Bleed Client Gallery Reader
let readerPhotosCache = [];

window.openPublicReader = async function (colId) {
  let col = allCollections.find((c) => c.id === colId);
  if (!col) {
    const snap = await getDoc(doc(db, "collections", colId));
    if (!snap.exists()) return;
    col = { id: snap.id, ...snap.data() };
    const uSnap = await getDoc(doc(db, "users", col.fgUid));
    col.fgProfile = uSnap.exists() ? uSnap.data() : { brand: col.fgBrand, wa: col.fgWa, ig: col.fgIg };
  }

  activeReaderCol = col;
  activeReaderSet = "ALL";
  favoritePhotos.clear();
  updateFavCounter();

  ["galleries", "photographers", "about", "studio"].forEach((v) => {
    document.getElementById("view-" + v).classList.add("hidden");
  });
  document.getElementById("view-reader").classList.remove("hidden");

  const coverEl = document.getElementById("reader-cover");
  coverEl.style.backgroundImage = col.coverUrl ? `url('${col.coverUrl}')` : "none";
  document.getElementById("reader-title").textContent = col.title;
  document.getElementById("reader-meta").textContent = `📅 ${col.date} • ⏰ ${col.startTime || ""} - ${col.endTime || ""} WIB • By ${col.fgProfile?.brand || col.fgBrand}`;
  document.getElementById("reader-price-label").textContent = `Rp ${Number(col.price || 20000).toLocaleString("id-ID")}/foto`;

  const q = query(collection(db, "collection_photos"), where("collectionId", "==", col.id));
  const pSnap = await getDocs(q);
  readerPhotosCache = [];
  pSnap.forEach((d) => readerPhotosCache.push({ id: d.id, ...d.data() }));
  readerPhotosCache.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  renderReaderTabs();
  renderReaderPhotos();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

function renderReaderTabs() {
  const sets = ["ALL", ...(activeReaderCol.sets || [])];
  const bar = document.getElementById("reader-set-tabs");
  bar.innerHTML = sets.map((s) => `
    <button class="set-tab ${s === activeReaderSet ? "active" : ""}" onclick="selectReaderSet('${escapeAttr(s)}')">
      ${s === "ALL" ? `Semua Foto (${readerPhotosCache.length})` : `📁 ${escapeHtml(s)}`}
    </button>
  `).join("");
}

window.selectReaderSet = function (setName) {
  activeReaderSet = setName;
  renderReaderTabs();
  renderReaderPhotos();
};

function renderReaderPhotos() {
  const grid = document.getElementById("reader-photos-grid");
  const list = activeReaderSet === "ALL"
    ? readerPhotosCache
    : readerPhotosCache.filter((p) => p.setName === activeReaderSet);

  if (!list.length) {
    grid.innerHTML = "<p style='color:var(--muted);grid-column:1/-1;text-align:center;padding:30px;'>Belum ada foto pada sesi jam ini.</p>";
    return;
  }

  grid.innerHTML = list.map((p, idx) => {
    const isFav = favoritePhotos.has(p.id);
    return `
      <div class="photo-tile">
        <img src="${p.imageUrl}" alt="${escapeHtml(p.fileName)}" onclick="openLightbox('${p.id}')" />
        <div class="photo-actions-overlay">
          <span style="font-size:0.74rem;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">#${idx + 1} ${escapeHtml(p.fileName || "")}</span>
          <button class="fav-btn ${isFav ? "selected" : ""}" onclick="togglePhotoFavorite('${p.id}')">
            ${isFav ? "♥ Dipilih" : "♡ Pilih"}
          </button>
        </div>
      </div>
    `;
  }).join("");
}

window.togglePhotoFavorite = function (photoId) {
  const photo = readerPhotosCache.find((p) => p.id === photoId);
  if (!photo) return;
  if (favoritePhotos.has(photoId)) {
    favoritePhotos.delete(photoId);
  } else {
    favoritePhotos.set(photoId, photo);
  }
  updateFavCounter();
  renderReaderPhotos();
};

function updateFavCounter() {
  document.getElementById("fav-count").textContent = favoritePhotos.size;
}

window.orderFavoritesWA = function () {
  if (!activeReaderCol) return;
  if (favoritePhotos.size === 0) {
    alert("Klik tombol '♡ Pilih' pada foto yang ingin kamu tebus terlebih dahulu.");
    return;
  }
  const waNum = normalizeWA(activeReaderCol.fgProfile?.wa || activeReaderCol.fgWa);
  if (!waNum) {
    alert("Fotografer belum melengkapi nomor WhatsApp.");
    return;
  }

  const pricePerPhoto = Number(activeReaderCol.price || 20000);
  const total = favoritePhotos.size * pricePerPhoto;
  const listText = Array.from(favoritePhotos.values())
    .map((p, i) => `${i + 1}. ${p.fileName || p.id} (${p.setName})`)
    .join("\n");

  const message = `Halo ${activeReaderCol.fgProfile?.brand || activeReaderCol.fgBrand}, saya ingin menebus *${favoritePhotos.size} Foto Full HD* dari galeri *${activeReaderCol.title}* (${activeReaderCol.date}) di PictRide:\n\n${listText}\n\nEstimasi Total: *Rp ${total.toLocaleString("id-ID")}*`;
  window.open(`https://wa.me/${waNum}?text=${encodeURIComponent(message)}`, "_blank");
};

// Lightbox
window.openLightbox = function (photoId) {
  const photo = readerPhotosCache.find((p) => p.id === photoId);
  if (!photo) return;
  lightboxPhoto = photo;
  document.getElementById("lb-img").src = photo.imageUrl;
  document.getElementById("lb-caption").textContent = photo.fileName || "Foto Preview";
  document.getElementById("lb-sub").textContent = `Set: ${photo.setName} • Harga HD: Rp ${Number(activeReaderCol.price || 20000).toLocaleString("id-ID")}`;
  document.getElementById("lb-fav-btn").textContent = favoritePhotos.has(photo.id) ? "♥ Dipilih" : "♡ Favorit";
  document.getElementById("modal-lightbox").classList.remove("hidden");
};

window.closeLightbox = function () {
  lightboxPhoto = null;
  document.getElementById("modal-lightbox").classList.add("hidden");
};

window.toggleLightboxFav = function () {
  if (!lightboxPhoto) return;
  togglePhotoFavorite(lightboxPhoto.id);
  document.getElementById("lb-fav-btn").textContent = favoritePhotos.has(lightboxPhoto.id) ? "♥ Dipilih" : "♡ Favorit";
};

window.orderSingleLightboxWA = function () {
  if (!lightboxPhoto || !activeReaderCol) return;
  const waNum = normalizeWA(activeReaderCol.fgProfile?.wa || activeReaderCol.fgWa);
  if (!waNum) {
    alert("Fotografer belum melengkapi nomor WhatsApp.");
    return;
  }
  const price = Number(activeReaderCol.price || 20000);
  const msg = `Halo ${activeReaderCol.fgProfile?.brand || activeReaderCol.fgBrand}, saya ingin menebus *1 Foto Full HD* dari *${activeReaderCol.title}* (${activeReaderCol.date}):\n- File: *${lightboxPhoto.fileName || lightboxPhoto.id}*\n- Sesi: ${lightboxPhoto.setName}\n- Harga: *Rp ${price.toLocaleString("id-ID")}*`;
  window.open(`https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`, "_blank");
};

// HTML Escaping Helpers
function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return String(str || "").replace(/'/g, "\'");
}

// Initial Load
loadPublicData();
