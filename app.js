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
let authMode = "login";
let albums = [];
let activeAlbum = null;
let activeSession = "";
let selectedPhoto = null;

const defaultAlbums = [
  {
    id: "demo-1",
    title: "Sunmori Lembang — Panorama Spot",
    fgName: "Cakra Hikari Studio",
    fgWa: "6281234567890",
    price: 20000,
    sessions: ["06:00 - 07:00 WIB", "07:00 - 08:00 WIB", "08:00 - 09:00 WIB"],
    photos: [
      { code: "IMG_001.JPG", session: "06:00 - 07:00 WIB", url: "https://unsplash.com" },
      { code: "IMG_002.JPG", session: "07:00 - 08:00 WIB", url: "https://unsplash.com" },
      { code: "IMG_003.JPG", session: "08:00 - 09:00 WIB", url: "https://unsplash.com" }
    ]
  }
];

function openModal(id, mode) {
  if (mode) {
    authMode = mode;
    updateAuthUI();
  }
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function toggleAuthMode() {
  authMode = authMode === "login" ? "register" : "login";
  updateAuthUI();
}

function updateAuthUI() {
  const isReg = authMode === "register";
  document.getElementById("authTitle").textContent = isReg ? "Daftar Akun FG PictRide" : "Masuk ke PictRide";
  document.getElementById("registerFields").classList.toggle("hidden", !isReg);
  document.getElementById("authSubmitBtn").textContent = isReg ? "Daftar Sekarang" : "Masuk";
  document.getElementById("switchAuthBtn").textContent = isReg ? "Sudah punya akun? Masuk" : "Belum punya akun? Daftar FG";
}

function loginGoogle() {
  const provider = new firebase.auth.GoogleAuthProvider();
  auth.signInWithPopup(provider)
    .then(() => closeModal("authModal"))
    .catch((err) => alert("Gagal login Google: " + err.message));
}

function handleEmailAuth(e) {
  e.preventDefault();
  const email = document.getElementById("inpEmail").value.trim();
  const pass = document.getElementById("inpPass").value;
  if (authMode === "register") {
    const name = document.getElementById("inpName").value.trim() || email.split("@")[0];
    const wa = document.getElementById("inpWa").value.trim().replace(/\D/g, "") || "6281234567890";
    auth.createUserWithEmailAndPassword(email, pass)
      .then((cred) => db.collection("users").doc(cred.user.uid).set({ name, email, wa, role: "fg" }))
      .then(() => closeModal("authModal"))
      .catch((err) => alert("Gagal daftar: " + err.message));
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
  document.getElementById("navGuest").classList.toggle("hidden", !!user);
  document.getElementById("navUser").classList.toggle("hidden", !user);
  if (user) {
    const isAdmin = user.email === SUPER_ADMIN;
    document.getElementById("roleBadge").textContent = isAdmin ? "SUPER ADMIN" : "FG STUDIO";
    document.getElementById("studioUserLabel").textContent = user.email;
    document.getElementById("adminBox").classList.toggle("hidden", !isAdmin);
    loadStudioData();
  }
});

function loadAlbums() {
  db.collection("albums").orderBy("createdAt", "desc").onSnapshot((snap) => {
    const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    albums = remote.length ? remote : defaultAlbums;
    if (!activeAlbum || !albums.find((a) => a.id === activeAlbum.id)) {
      selectAlbum(albums[0].id);
    } else {
      renderDirectory();
      renderGallery();
    }
  }, () => {
    albums = defaultAlbums;
    selectAlbum(albums[0].id);
  });
}

function renderDirectory() {
  const q = document.getElementById("searchInput").value.toLowerCase();
  const filtered = albums.filter((a) => a.title.toLowerCase().includes(q) || a.fgName.toLowerCase().includes(q));
  document.getElementById("fgGrid").innerHTML = filtered.map((a) => `
    <button type="button" class="fg-card ${activeAlbum && activeAlbum.id === a.id ? "active" : ""}" onclick="selectAlbum('${a.id}')">
      <h3>${a.fgName}</h3>
      <p class="muted">${a.title}</p>
      <p class="muted" style="margin-top:6px;font-weight:600;">Min. Tebus Rp ${Number(a.price).toLocaleString("id-ID")}</p>
    </button>
  `).join("");
}

function selectAlbum(id) {
  activeAlbum = albums.find((a) => a.id === id) || albums[0];
  activeSession = activeAlbum.sessions[0] || "";
  renderDirectory();
  renderGallery();
}

function setSession(ses) {
  activeSession = ses;
  renderGallery();
}

function renderGallery() {
  if (!activeAlbum) return;
  document.getElementById("activeAlbumTitle").textContent = activeAlbum.title;
  document.getElementById("activeAlbumMeta").textContent = `FG: ${activeAlbum.fgName} • Min. Tebus HD Rp ${Number(activeAlbum.price).toLocaleString("id-ID")}/foto`;

  document.getElementById("sessionTabs").innerHTML = activeAlbum.sessions.map((s) => `
    <button type="button" class="tab-pill ${s === activeSession ? "active" : ""}" onclick="setSession('${s}')">${s}</button>
  `).join("");

  const photos = (activeAlbum.photos || []).filter((p) => !activeSession || p.session === activeSession);
  document.getElementById("photoGrid").innerHTML = photos.length ? photos.map((p) => `
    <div class="photo-card">
      <div class="photo-wrap">
        <img src="${p.url}" alt="${p.code}" loading="lazy" />
        <div class="wm-overlay">PICTRIDE PREVIEW</div>
      </div>
      <div class="photo-foot">
        <span class="photo-code">${p.code}</span>
        <button type="button" class="btn-dark" onclick="openRedeem('${p.code}')">Tebus HD</button>
      </div>
    </div>
  `).join("") : `<p class="muted">Belum ada foto di folder sesi jam ini.</p>`;
}

function openRedeem(code) {
  selectedPhoto = code;
  const minPrice = Math.max(20000, Number(activeAlbum.price) || 20000);
  document.getElementById("redeemSubtitle").textContent = `Kode: ${code} • Sesi: ${activeSession}`;
  const priceInp = document.getElementById("redeemPrice");
  priceInp.min = minPrice;
  priceInp.value = minPrice;
  openModal("redeemModal");
}

function submitWhatsAppOrder(e) {
  e.preventDefault();
  const nominal = Number(document.getElementById("redeemPrice").value);
  if (nominal < 20000) return alert("Nominal tebus HD minimal Rp 20.000");
  const rider = document.getElementById("redeemRider").value.trim();
  const wa = (activeAlbum.fgWa || "6281234567890").replace(/\D/g, "");
  const text = `Halo ${activeAlbum.fgName}, saya mau tebus foto Full HD dari PictRide:%0A- Spot: ${activeAlbum.title}%0A- Sesi: ${activeSession}%0A- Kode File: ${selectedPhoto}%0A- Rider: ${rider}%0A- Nominal Tebus: Rp ${nominal.toLocaleString("id-ID")}`;

  db.collection("transactions").add({
    albumTitle: activeAlbum.title,
    fgName: activeAlbum.fgName,
    photoCode: selectedPhoto,
    rider,
    nominal,
    createdAt: Date.now()
  }).catch(() => {});

  window.open(`https://wa.me{wa}?text=${text}`, "_blank");
  closeModal("redeemModal");
}

function openStudio() {
  openModal("studioModal");
  loadStudioData();
}

async function createAlbum(e) {
  e.preventDefault();
  if (!currentUser) return;
  const title = document.getElementById("albTitle").value.trim();
  const sessions = document.getElementById("albSessions").value.split(",").map((s) => s.trim()).filter(Boolean);
  const price = Math.max(20000, Number(document.getElementById("albPrice").value));
  const rawUrls = document.getElementById("albPhotos").value.split("\n").map((u) => u.trim()).filter(Boolean);
  const userDoc = await db.collection("users").doc(currentUser.uid).get();
  const profile = userDoc.exists ? userDoc.data() : {};

  const photos = rawUrls.map((url, idx) => ({
    code: `IMG_${String(idx + 1).padStart(3, "0")}.JPG`,
    session: sessions[idx % sessions.length] || sessions[0],
    url
  }));

  await db.collection("albums").add({
    uid: currentUser.uid,
    fgName: profile.name || currentUser.displayName || currentUser.email.split("@")[0],
    fgWa: profile.wa || "6281234567890",
    title,
    sessions,
    price,
    photos,
    createdAt: Date.now()
  });

  e.target.reset();
  alert("Album berhasil dipublikasikan ke kolom FG!");
}

function loadStudioData() {
  if (!currentUser) return;
  const mine = albums.filter((a) => a.uid === currentUser.uid || currentUser.email === SUPER_ADMIN);
  document.getElementById("studioAlbumList").innerHTML = mine.map((a) => `
    <div class="studio-item">
      <div><strong>${a.title}</strong><br><span class="muted">${a.fgName} • ${a.sessions.length} Sesi</span></div>
      ${a.id !== "demo-1" ? `<button type="button" class="btn-text" onclick="deleteAlbum('${a.id}')">Hapus</button>` : ""}
    </div>
  `).join("");

  if (currentUser.email === SUPER_ADMIN) {
    db.collection("transactions").orderBy("createdAt", "desc").limit(10).get().then((snap) => {
      document.getElementById("adminLogList").innerHTML = snap.docs.map((d) => {
        const t = d.data();
        return `<div class="studio-item"><span>${t.photoCode} (${t.rider})</span><strong>Rp ${Number(t.nominal).toLocaleString("id-ID")}</strong></div>`;
      }).join("") || `<p class="muted">Belum ada log transaksi.</p>`;
    });
  }
}

function deleteAlbum(id) {
  if (confirm("Hapus album ini?")) db.collection("albums").doc(id).delete();
}

loadAlbums();
