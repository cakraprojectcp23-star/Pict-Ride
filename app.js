const firebaseConfig = {
  apiKey: "AIzaSyDtdUDua1Seawf8I60l-yDoSzukScTUw-c",
  authDomain: "https://firebaseapp.com",
  projectId: "pictride",
  storageBucket: "pictride.firebasestorage.app",
  messagingSenderId: "849302719044",
  appId: "1:849302719044:web:9b7d6f24e7f4831d81c44b"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();
const SUPER_ADMIN = "cakraproject.cp23@gmail.com";

let currentUser = null;
let currentProfile = null;
let authMode = "login";
let fgAccounts = [];
let albums = [];
let selectedFgUid = "";
let activeAlbum = null;
let activeSession = "";
let selectedPhotoCode = "";

const defaultFg = [
  {
    uid: "fg-demo",
    name: "Cakra Hikari Studio",
    city: "Bandung — Lembang & Panorama",
    wa: "6281234567890",
    avatar: "/app-icon.png",
    status: "approved"
  }
];

const defaultAlbums = [
  {
    id: "album-demo",
    uid: "fg-demo",
    fgName: "Cakra Hikari Studio",
    fgWa: "6281234567890",
    title: "Sunmori Lembang — Panorama Spot",
    cover: "https://unsplash.com",
    price: 20000,
    sessions: ["06:00 - 07:00 WIB", "07:00 - 08:00 WIB", "08:00 - 09:00 WIB"],
    photos: [
      { code: "IMG_001.JPG", session: "06:00 - 07:00 WIB", url: "https://unsplash.com" },
      { code: "IMG_002.JPG", session: "07:00 - 08:00 WIB", url: "https://unsplash.com" },
      { code: "IMG_003.JPG", session: "08:00 - 09:00 WIB", url: "https://unsplash.com" }
    ]
  }
];

// --- Modal & Navigasi ---
function openAuth(mode) {
  authMode = mode || "login";
  updateAuthUI();
  document.getElementById("authModal").classList.remove("hide");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hide");
}

function toggleAuthMode() {
  authMode = authMode === "login" ? "register" : "login";
  updateAuthUI();
}

function updateAuthUI() {
  const isReg = authMode === "register";
  document.getElementById("authModalTitle").textContent = isReg ? "Daftar Akun FG Baru" : "Masuk ke PictRide";
  document.getElementById("registerFields").classList.toggle("hide", !isReg);
  document.getElementById("authSubmitBtn").textContent = isReg ? "Kirim Pendaftaran FG" : "Masuk";
  document.getElementById("toggleAuthBtn").textContent = isReg ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar sebagai FG";
}

function resetView() {
  selectedFgUid = "";
  document.getElementById("globalSearch").value = "";
  renderFgDirectory();
  renderAlbumList();
}

// --- Autentikasi Google & Email ---
function loginWithGoogle() {
  const provider = new firebase.auth.GoogleAuthProvider();
  auth.signInWithPopup(provider)
    .then(async (res) => {
      const u = res.user;
      const ref = db.collection("users").doc(u.uid);
      const snap = await ref.get();
      if (!snap.exists) {
        const isAdmin = u.email === SUPER_ADMIN;
        await ref.set({
          uid: u.uid,
          name: u.displayName || u.email.split("@")[0],
          email: u.email,
          wa: "6281234567890",
          city: "Indonesia",
          avatar: u.photoURL || "/app-icon.png",
          status: isAdmin ? "approved" : "pending",
          role: isAdmin ? "admin" : "fg",
          createdAt: Date.now()
        });
      }
      closeModal("authModal");
    })
    .catch((err) => alert("Gagal login Google: " + err.message));
}

function handleEmailAuth(e) {
  e.preventDefault();
  const email = document.getElementById("authEmail").value.trim();
  const pass = document.getElementById("authPassword").value;

  if (authMode === "register") {
    const name = document.getElementById("regStudioName").value.trim() || email.split("@")[0];
    const wa = document.getElementById("regWhatsapp").value.replace(/\D/g, "") || "6281234567890";
    const city = document.getElementById("regCity").value.trim() || "Indonesia";
    const isAdmin = email === SUPER_ADMIN;

    auth.createUserWithEmailAndPassword(email, pass)
      .then((cred) => db.collection("users").doc(cred.user.uid).set({
        uid: cred.user.uid,
        name,
        email,
        wa,
        city,
        avatar: "/app-icon.png",
        status: isAdmin ? "approved" : "pending",
        role: isAdmin ? "admin" : "fg",
        createdAt: Date.now()
      }))
      .then(() => {
        closeModal("authModal");
        if (!isAdmin) alert("Pendaftaran berhasil! Akun Anda menunggu persetujuan Admin (cakraproject.cp23@gmail.com).");
      })
      .catch((err) => alert("Gagal mendaftar: " + err.message));
  } else {
    auth.signInWithEmailAndPassword(email, pass)
      .then(() => closeModal("authModal"))
      .catch((err) => alert("Gagal masuk: " + err.message));
  }
}

function logoutUser() {
  auth.signOut();
}

auth.onAuthStateChanged(async (user) => {
  currentUser = user;
  document.getElementById("guestActions").classList.toggle("hide", !!user);
  document.getElementById("userActions").classList.toggle("hide", !user);

  if (user) {
    const isAdmin = user.email === SUPER_ADMIN;
    const snap = await db.collection("users").doc(user.uid).get();
    currentProfile = snap.exists ? snap.data() : {
      uid: user.uid,
      name: user.displayName || user.email.split("@")[0],
      email: user.email,
      wa: "6281234567890",
      city: "Indonesia",
      avatar: "/app-icon.png",
      status: isAdmin ? "approved" : "pending"
    };

    if (isAdmin && currentProfile.status !== "approved") {
      currentProfile.status = "approved";
      await db.collection("users").doc(user.uid).set(currentProfile, { merge: true });
    }

    document.getElementById("userBadge").textContent = isAdmin ? "SUPER ADMIN" : (currentProfile.status === "approved" ? "FG AKTIF" : "PENDING");
  } else {
    currentProfile = null;
  }
});

// --- Memuat Data Direktori FG & Album ---
function initDataListeners() {
  db.collection("users").where("status", "==", "approved").onSnapshot((snap) => {
    const approved = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
    fgAccounts = approved.length ? approved : defaultFg;
    renderFgDirectory();
  }, () => {
    fgAccounts = defaultFg;
    renderFgDirectory();
  });

  db.collection("albums").orderBy("createdAt", "desc").onSnapshot((snap) => {
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    albums = list.length ? list : defaultAlbums;
    if (!activeAlbum || !albums.find((a) => a.id === activeAlbum.id)) {
      selectAlbum(albums[0].id);
    } else {
      renderAlbumList();
      renderPhotoCatalog();
    }
  }, () => {
    albums = defaultAlbums;
    selectAlbum(albums[0].id);
  });
}

// --- Render Bagian 1: Akun FG ---
function renderFgDirectory() {
  const q = (document.getElementById("globalSearch").value || "").toLowerCase();
  const filtered = fgAccounts.filter((fg) =>
    (fg.name || "").toLowerCase().includes(q) || (fg.city || "").toLowerCase().includes(q)
  );

  document.getElementById("fgAccountGrid").innerHTML = filtered.length ? filtered.map((fg) => {
    const count = albums.filter((a) => a.uid === fg.uid).length;
    return `
      <button type="button" class="fg-card ${selectedFgUid === fg.uid ? "active" : ""}" onclick="filterByFg('${fg.uid}', '${fg.name.replace(/'/g, "")}')">
        <img src="${fg.avatar || "/app-icon.png"}" alt="${fg.name}" class="fg-avatar" />
        <div class="fg-meta">
          <h3>${fg.name}</h3>
          <p class="muted">${fg.city || "Indonesia"} &bull; ${count} Album</p>
        </div>
      </button>
    `;
  }).join("") : `<p class="muted">Fotografer tidak ditemukan.</p>`;
}

function filterByFg(uid, name) {
  selectedFgUid = uid;
  document.getElementById("selectedFgHeading").textContent = `Album Milik ${name}`;
  document.getElementById("showAllAlbumsBtn").classList.remove("hide");
  renderFgDirectory();
  renderAlbumList();
}

function clearFgFilter() {
  selectedFgUid = "";
  document.getElementById("selectedFgHeading").textContent = "Semua Album Liputan";
  document.getElementById("showAllAlbumsBtn").classList.add("hide");
  renderFgDirectory();
  renderAlbumList();
}

// --- Render Bagian 2: Koleksi Album ---
function renderAlbumList() {
  const q = (document.getElementById("globalSearch").value || "").toLowerCase();
  const list = albums.filter((a) => {
    const matchFg = !selectedFgUid || a.uid === selectedFgUid;
    const matchSearch = !q || a.title.toLowerCase().includes(q) || a.fgName.toLowerCase().includes(q);
    return matchFg && matchSearch;
  });

  document.getElementById("albumListGrid").innerHTML = list.length ? list.map((a) => `
    <button type="button" class="album-card ${activeAlbum && activeAlbum.id === a.id ? "active" : ""}" onclick="selectAlbum('${a.id}')">
      <img src="${a.cover || "https://unsplash.com"}" alt="${a.title}" class="album-cover" />
      <div class="album-body">
        <h3>${a.title}</h3>
        <p class="muted">${a.fgName} &bull; ${(a.sessions || []).length} Sesi Jam</p>
      </div>
    </button>
  `).join("") : `<p class="muted">Belum ada album pada fotografer ini.</p>`;
}

function selectAlbum(id) {
  activeAlbum = albums.find((a) => a.id === id) || albums[0];
  activeSession = (activeAlbum.sessions && activeAlbum.sessions[0]) || "";
  renderAlbumList();
  renderPhotoCatalog();
}

function switchSession(ses) {
  activeSession = ses;
  renderPhotoCatalog();
}

// --- Render Bagian 3: Galeri Foto & Folder Jam ---
function renderPhotoCatalog() {
  if (!activeAlbum) return;
  document.getElementById("activeAlbumTitle").textContent = activeAlbum.title;
  document.getElementById("activeAlbumSub").textContent = `FG: ${activeAlbum.fgName} • Tarif Tebus HD: Rp ${Number(activeAlbum.price).toLocaleString("id-ID")} / foto`;

  document.getElementById("sessionFolderBar").innerHTML = (activeAlbum.sessions || []).map((s) => `
