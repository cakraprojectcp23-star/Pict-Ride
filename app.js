// PictRide Main Application Logic
// Dikembangkan oleh Cakra Hikari | pict-ride.vercel.app

import {
  auth,
  db,
  googleProvider,
  SUPER_ADMIN_EMAIL,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  query,
  orderBy,
  serverTimestamp
} from "./firebase-config.js";

// State Global Aplikasi
let currentUser = null;
let currentUserProfile = null;
let authMode = "login"; // 'login' | 'register'
let activeAlbum = null;
let activeSession = null;
let selectedRedeemPhoto = null;

// Data Kurasi Awal (Fallback jika Firestore kosong agar tampilan langsung hidup)
const SAMPLE_DATA = [
  {
    fgId: "fg-cakra-hikari",
    fgName: "Cakra Hikari Studio",
    fgCity: "Bandung, Jawa Barat",
    fgBio: "Spesialis liputan Sunmori Lembang, Ciwidey, dan Trackday Sentul.",
    whatsapp: "6281234567890",
    albums: [
      {
        id: "alb-lembang-01",
        title: "Sunmori Lembang — Panorama Spot",
        category: "Sunmori / Motor",
        date: "Minggu, 27 Des 2026",
        minPrice: 20000,
        coverUrl: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=900&q=80",
        sessions: ["06:00 - 07:00 WIB", "07:00 - 08:00 WIB", "08:00 - 09:00 WIB"],
        photos: [
          {
            id: "ph-101",
            code: "CKR_0412.JPG",
            session: "06:00 - 07:00 WIB",
            previewUrl: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=800&q=80",
            hdUrl: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=2000&q=95"
          },
          {
            id: "ph-102",
            code: "CKR_0489.JPG",
            session: "07:00 - 08:00 WIB",
            previewUrl: "https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=800&q=80",
            hdUrl: "https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=2000&q=95"
          },
          {
            id: "ph-103",
            code: "CKR_0514.JPG",
            session: "08:00 - 09:00 WIB",
            previewUrl: "https://images.unsplash.com/photo-1609630875171-b1321377ee65?auto=format&fit=crop&w=800&q=80",
            hdUrl: "https://images.unsplash.com/photo-1609630875171-b1321377ee65?auto=format&fit=crop&w=2000&q=95"
          }
        ]
      }
    ]
  },
  {
    fgId: "fg-raka-lens",
    fgName: "Raka Peloton Lens",
    fgCity: "Jakarta Selatan",
    fgBio: "Dokumentasi Roadbike Sudirman Loop & Running Event.",
    whatsapp: "6281298765432",
    albums: [
      {
        id: "alb-sudirman-01",
        title: "Sudirman Morning Loop — Dukuh Atas",
        category: "Roadbike / Sepeda",
        date: "Sabtu, 26 Des 2026",
        minPrice: 20000,
        coverUrl: "https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=900&q=80",
        sessions: ["05:30 - 06:30 WIB", "06:30 - 07:30 WIB"],
        photos: [
          {
            id: "ph-201",
            code: "RKA_1102.JPG",
            session: "05:30 - 06:30 WIB",
            previewUrl: "https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=800&q=80",
            hdUrl: "https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=2000&q=95"
          },
          {
            id: "ph-202",
            code: "RKA_1188.JPG",
            session: "06:30 - 07:30 WIB",
            previewUrl: "https://images.unsplash.com/photo-1541625602330-2277a4c46182?auto=format&fit=crop&w=800&q=80",
            hdUrl: "https://images.unsplash.com/photo-1541625602330-2277a4c46182?auto=format&fit=crop&w=2000&q=95"
          }
        ]
      }
    ]
  }
];

let directoryState = [...SAMPLE_DATA];

// Format Rupiah
function formatRupiah(amount) {
  return "Rp " + Number(amount || 20000).toLocaleString("id-ID");
}

// ==========================================
// 1. AUTENTIKASI FIREBASE (GOOGLE & EMAIL)
// ==========================================
onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  const loggedOutEl = document.getElementById("authLoggedOut");
  const loggedInEl = document.getElementById("authLoggedIn");
  const roleBadgeEl = document.getElementById("userRoleBadge");
  const emailEl = document.getElementById("userDisplayEmail");

  if (user) {
    loggedOutEl.classList.add("hidden");
    loggedInEl.classList.remove("hidden");
    loggedInEl.classList.add("flex");
    emailEl.textContent = user.email;

    const isSuperAdmin = user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      currentUserProfile = snap.data();
    } else {
      currentUserProfile = {
        uid: user.uid,
        name: user.displayName || user.email.split("@")[0],
        email: user.email,
        role: isSuperAdmin ? "superadmin" : "client",
        verifiedFg: isSuperAdmin,
        createdAt: serverTimestamp()
      };
      await setDoc(userRef, currentUserProfile);
    }

    if (isSuperAdmin) {
      currentUserProfile.role = "superadmin";
      roleBadgeEl.textContent = "Super Admin";
      roleBadgeEl.className = "text-[10px] uppercase tracking-[0.2em] px-2.5 py-1 bg-ink text-white";
    } else if (currentUserProfile.role === "fg") {
      roleBadgeEl.textContent = currentUserProfile.verifiedFg ? "FG Verified" : "FG Pending";
    } else {
      roleBadgeEl.textContent = "Klien / Rider";
    }
  } else {
    currentUserProfile = null;
    loggedOutEl.classList.remove("hidden");
    loggedInEl.classList.add("hidden");
    loggedInEl.classList.remove("flex");
  }
});

window.openAuthModal = function (mode = "login") {
  authMode = mode;
  updateAuthModalUI();
  const modal = document.getElementById("authModal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
};

window.closeAuthModal = function () {
  const modal = document.getElementById("authModal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
};

window.toggleAuthMode = function () {
  authMode = authMode === "login" ? "register" : "login";
  updateAuthModalUI();
};

function updateAuthModalUI() {
  const isReg = authMode === "register";
  document.getElementById("authModalTitle").textContent = isReg ? "Daftar Akun PictRide" : "Masuk ke PictRide";
  document.getElementById("registerNameGroup").classList.toggle("hidden", !isReg);
  document.getElementById("registerRoleGroup").classList.toggle("hidden", !isReg);
  document.getElementById("authSubmitBtn").textContent = isReg ? "Buat Akun Sekarang" : "Masuk dengan Email";
  document.getElementById("authSwitchText").textContent = isReg ? "Sudah memiliki akun?" : "Belum punya akun?";
  document.getElementById("authSwitchBtn").textContent = isReg ? "Masuk di sini" : "Daftar sekarang";
}

window.handleGoogleLogin = async function () {
  try {
    await signInWithPopup(auth, googleProvider);
    closeAuthModal();
  } catch (err) {
    alert("Gagal masuk dengan Google: " + err.message);
  }
};

window.handleEmailAuth = async function (event) {
  event.preventDefault();
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  const name = document.getElementById("authName").value.trim();
  const role = document.getElementById("authRole").value;

  try {
    if (authMode === "register") {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) {
        await updateProfile(cred.user, { displayName: name });
      }
      const isSuperAdmin = email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
      await setDoc(doc(db, "users", cred.user.uid), {
        uid: cred.user.uid,
        name: name || email.split("@")[0],
        email,
        role: isSuperAdmin ? "superadmin" : role,
        verifiedFg: isSuperAdmin,
        createdAt: serverTimestamp()
      });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    closeAuthModal();
  } catch (err) {
    alert("Autentikasi gagal: " + err.message);
  }
};

window.handleLogout = async function () {
  await signOut(auth);
};

// ==========================================
// 2. RENDER DAFTAR FG & KOLOM ALBUM PER FG
// ==========================================
async function loadFirestoreAlbums() {
  try {
    const q = query(collection(db, "albums"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const grouped = {};
      snapshot.forEach((docSnap) => {
        const data = { id: docSnap.id, ...docSnap.data() };
        const key = data.fgId || data.fgEmail || "fg-default";
        if (!grouped[key]) {
          grouped[key] = {
            fgId: key,
            fgName: data.fgName || "Fotografer PictRide",
            fgCity: data.fgCity || "Indonesia",
            fgBio: data.fgBio || "Fotografer Terverifikasi PictRide",
            whatsapp: data.whatsapp || "6281234567890",
            albums: []
          };
        }
        grouped[key].albums.push(data);
      });
      directoryState = [...Object.values(grouped), ...SAMPLE_DATA];
    }
  } catch (err) {
    console.warn("Memuat katalog lokal awal:", err.message);
  }
  renderFgDirectory();
  if (directoryState.length > 0 && directoryState[0].albums.length > 0) {
    selectAlbum(directoryState[0].fgId, directoryState[0].albums[0].id);
  }
}

function renderFgDirectory() {
  const container = document.getElementById("fgDirectoryContainer");
  const keyword = (document.getElementById("globalSearchInput")?.value || "").toLowerCase();
  const category = document.getElementById("categoryFilter")?.value || "all";

  container.innerHTML = "";

  directoryState.forEach((fg) => {
    const filteredAlbums = fg.albums.filter((alb) => {
      const matchCat = category === "all" || alb.category === category;
      const matchKey =
        !keyword ||
        fg.fgName.toLowerCase().includes(keyword) ||
        alb.title.toLowerCase().includes(keyword) ||
        (alb.date && alb.date.toLowerCase().includes(keyword));
      return matchCat && matchKey;
    });

    if (filteredAlbums.length === 0) return;

    const fgBlock = document.createElement("div");
    fgBlock.className = "bg-white border border-hairline p-6 sm:p-8 animate-editorial";

    const albumsHtml = filteredAlbums
      .map(
        (alb) => `
        <article
          onclick="selectAlbum('${fg.fgId}', '${alb.id}')"
          class="group cursor-pointer border border-hairline bg-canvas hover:border-ink transition flex flex-col justify-between"
        >
          <div>
            <div class="aspect-[4/3] overflow-hidden bg-neutral-100 relative">
              <img src="${alb.coverUrl}" alt="${alb.title}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
              <span class="absolute top-3 left-3 bg-white/95 px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-ink">
                ${alb.category}
              </span>
            </div>
            <div class="p-4">
              <p class="text-[10px] uppercase tracking-[0.18em] text-muted mb-1">${alb.date || "Terbaru"}</p>
              <h4 class="font-serif text-xl font-medium group-hover:underline">${alb.title}</h4>
              <p class="text-xs text-muted mt-2">
                ${(alb.sessions || []).length} Folder Sesi Jam &bull; Min. ${formatRupiah(alb.minPrice || 20000)}
              </p>
            </div>
          </div>
          <div class="px-4 py-3 border-t border-hairline flex items-center justify-between text-[10px] uppercase tracking-[0.2em]">
            <span>Buka Galeri</span>
            <span>&rarr;</span>
          </div>
        </article>
      `
      )
      .join("");

    fgBlock.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-6 border-b border-hairline">
        <div>
          <div class="flex items-center gap-2.5">
            <h3 class="font-serif text-2xl sm:text-3xl font-normal">${fg.fgName}</h3>
            <span class="text-[10px] uppercase tracking-[0.2em] px-2 py-0.5 border border-ink text-ink">FG</span>
          </div>
          <p class="text-xs text-muted mt-1">${fg.fgCity} &mdash; ${fg.fgBio}</p>
        </div>
        <div class="text-xs uppercase tracking-[0.18em] text-muted">
          ${filteredAlbums.length} Album Tersedia
        </div>
      </div>
      <div class="fg-album-grid">
        ${albumsHtml}
      </div>
    `;

    container.appendChild(fgBlock);
  });
}

// ==========================================
// 3. CLIENT GALLERY & FOLDER SESI JAM
// ==========================================
window.selectAlbum = function (fgId, albumId) {
  const fg = directoryState.find((item) => item.fgId === fgId);
  if (!fg) return;
  const album = fg.albums.find((item) => item.id === albumId);
  if (!album) return;

  activeAlbum = { ...album, fgName: fg.fgName, fgWhatsapp: fg.whatsapp };
  activeSession = album.sessions && album.sessions.length > 0 ? album.sessions[0] : "Semua Sesi";

  document.getElementById("activeAlbumTitle").textContent = album.title;
  document.getElementById("activeAlbumMeta").textContent =
    `Oleh ${fg.fgName} • ${album.date || "Sesi Liputan"} • Minimal Tebus HD ${formatRupiah(album.minPrice || 20000)}/foto`;

  renderSessionFolders();
  renderPhotoGrid();

  const target = document.getElementById("client-galleries");
  if (target && window.scrollY > 200) {
    target.scrollIntoView({ behavior: "smooth" });
  }
};

function renderSessionFolders() {
  const bar = document.getElementById("sessionFoldersBar");
  if (!activeAlbum) return;

  const sessions = ["Semua Sesi", ...(activeAlbum.sessions || [])];
  bar.innerHTML = sessions
    .map(
      (sess) => `
      <button
        type="button"
        onclick="switchSessionFolder('${sess}')"
        class="session-tab ${activeSession === sess ? "active" : ""}"
      >
        ${sess}
      </button>
    `
    )
    .join("");
}

window.switchSessionFolder = function (sessionName) {
  activeSession = sessionName;
  renderSessionFolders();
  renderPhotoGrid();
};

function renderPhotoGrid() {
  const grid = document.getElementById("photoGridContainer");
  if (!activeAlbum) return;

  const photos = (activeAlbum.photos || []).filter(
    (ph) => activeSession === "Semua Sesi" || ph.session === activeSession
  );

  if (photos.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full border border-hairline bg-white p-12 text-center text-sm text-muted">
        Belum ada foto di folder sesi <span class="text-ink font-medium">${activeSession}</span>.
      </div>
    `;
    return;
  }

  grid.innerHTML = photos
    .map(
      (ph) => `
      <div class="gallery-card flex flex-col justify-between animate-editorial">
        <div class="relative aspect-[4/3] overflow-hidden bg-neutral-100">
          <img src="${ph.previewUrl}" alt="${ph.code}" loading="lazy" class="w-full h-full object-cover" />
          <div class="watermark-overlay">
            <span class="watermark-badge">PICTRIDE PREVIEW</span>
          </div>
          <span class="absolute bottom-3 left-3 bg-black/75 text-white text-[10px] tracking-[0.18em] uppercase px-2.5 py-1">
            ${ph.session}
          </span>
        </div>
        <div class="p-5 flex items-center justify-between gap-3">
          <div>
            <p class="text-xs font-medium tracking-wider uppercase">${ph.code}</p>
            <p class="text-[11px] text-muted mt-0.5">HD Tanpa Watermark &bull; ${formatRupiah(activeAlbum.minPrice || 20000)}</p>
          </div>
          <button
            type="button"
            onclick="openRedeemModal('${ph.id}')"
            class="px-4 py-2.5 bg-ink text-white text-[11px] uppercase tracking-[0.18em] hover:bg-neutral-800 transition shrink-0"
          >
            Tebus HD
          </button>
        </div>
      </div>
    `
    )
    .join("");
}

// ==========================================
// 4. TEBUS FOTO HD (MINIMAL RP 20.000)
// ==========================================
window.openRedeemModal = function (photoId) {
  if (!activeAlbum) return;
  const photo = (activeAlbum.photos || []).find((p) => p.id === photoId);
  if (!photo) return;

  selectedRedeemPhoto = photo;
  const minPrice = Math.max(20000, Number(activeAlbum.minPrice || 20000));

  document.getElementById("redeemPreviewImg").src = photo.previewUrl;
  document.getElementById("redeemPhotoCode").textContent = photo.code;
  document.getElementById("redeemFgName").textContent = "FG: " + activeAlbum.fgName;
  document.getElementById("redeemSessionLabel").textContent = "Sesi: " + photo.session;

  const amountInput = document.getElementById("redeemAmountInput");
  amountInput.min = minPrice;
  amountInput.value = minPrice;

  const modal = document.getElementById("redeemModal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
};

window.closeRedeemModal = function () {
  const modal = document.getElementById("redeemModal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
};

window.submitRedeemRequest = async function (event) {
  event.preventDefault();
  if (!selectedRedeemPhoto || !activeAlbum) return;

  const amount = Number(document.getElementById("redeemAmountInput").value);
  const contact = document.getElementById("redeemContactInput").value.trim();

  if (amount < 20000) {
    alert("Nominal tebus foto HD minimal Rp 20.000.");
    return;
  }

  try {
    await addDoc(collection(db, "redemptions"), {
      albumId: activeAlbum.id,
      albumTitle: activeAlbum.title,
      fgName: activeAlbum.fgName,
      photoCode: selectedRedeemPhoto.code,
      session: selectedRedeemPhoto.session,
      amount,
      buyerEmail: currentUser ? currentUser.email : "guest@pictride.id",
      buyerContact: contact,
      status: "pending_verification",
      createdAt: serverTimestamp()
    });

    const waNumber = activeAlbum.fgWhatsapp || "6281234567890";
    const waText = encodeURIComponent(
      `Halo ${activeAlbum.fgName}, saya ingin Tebus HD foto di PictRide:\n` +
        `• Album: ${activeAlbum.title}\n` +
        `• Sesi: ${selectedRedeemPhoto.session}\n` +
        `• Kode Foto: ${selectedRedeemPhoto.code}\n` +
        `• Nominal: ${formatRupiah(amount)}\n` +
        `• Kontak/Pengirim: ${contact}`
    );

    closeRedeemModal();
    window.open(`https://wa.me/${waNumber}?text=${waText}`, "_blank");
  } catch (err) {
    alert("Gagal mencatat permintaan tebus HD: " + err.message);
  }
};

// ==========================================
// 5. STUDIO FG & SUPER ADMIN PANEL
// ==========================================
window.openDashboardModal = async function () {
  if (!currentUser) {
    openAuthModal("login");
    return;
  }

  const isSuperAdmin = currentUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
  document.getElementById("superAdminSection").classList.toggle("hidden", !isSuperAdmin);

  if (isSuperAdmin) {
    await loadAdminTransactions();
  }

  const modal = document.getElementById("dashboardModal");
  modal.classList.remove("hidden");
  modal.classList.add("flex");
};

window.closeDashboardModal = function () {
  const modal = document.getElementById("dashboardModal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
};

window.handleCreateAlbum = async function (event) {
  event.preventDefault();
  if (!currentUser) return;

  const title = document.getElementById("newAlbumTitle").value.trim();
  const category = document.getElementById("newAlbumCategory").value;
  const sessionsRaw = document.getElementById("newAlbumSessions").value;
  const minPrice = Math.max(20000, Number(document.getElementById("newAlbumPrice").value));

  const sessions = sessionsRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    await addDoc(collection(db, "albums"), {
      fgId: currentUser.uid,
      fgEmail: currentUser.email,
      fgName: currentUserProfile?.name || currentUser.displayName || currentUser.email.split("@")[0],
      fgCity: "Indonesia",
      fgBio: "Fotografer Aktif PictRide",
      title,
      category,
      date: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }),
      minPrice,
      coverUrl: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=900&q=80",
      sessions: sessions.length > 0 ? sessions : ["07:00 - 08:00 WIB"],
      photos: [
        {
          id: "ph-" + Date.now(),
          code: "NEW_0001.JPG",
          session: sessions[0] || "07:00 - 08:00 WIB",
          previewUrl: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=800&q=80",
          hdUrl: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=2000&q=95"
        }
      ],
      createdAt: serverTimestamp()
    });

    alert("Album berhasil dipublikasikan ke kolom FG!");
    closeDashboardModal();
    await loadFirestoreAlbums();
  } catch (err) {
    alert("Gagal membuat album: " + err.message);
  }
};

async function loadAdminTransactions() {
  const listEl = document.getElementById("adminTransactionsList");
  listEl.innerHTML = "<p class='text-muted'>Memuat log tebus HD...</p>";
  try {
    const q = query(collection(db, "redemptions"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    if (snap.empty) {
      listEl.innerHTML = "<p class='text-muted'>Belum ada transaksi tebus HD tercatat.</p>";
      return;
    }
    listEl.innerHTML = "";
    snap.forEach((docSnap) => {
      const tx = docSnap.data();
      const row = document.createElement("div");
      row.className = "flex flex-wrap items-center justify-between gap-2 border border-hairline p-3 bg-canvas";
      row.innerHTML = `
        <div>
          <span class="font-medium">${tx.photoCode}</span> (${tx.albumTitle}) &mdash;
          <span class="text-muted">${tx.buyerContact}</span>
        </div>
        <div class="flex items-center gap-3">
          <span class="font-medium">${formatRupiah(tx.amount)}</span>
          <span class="px-2 py-0.5 text-[10px] uppercase tracking-wider border border-ink">${tx.status}</span>
        </div>
      `;
      listEl.appendChild(row);
    });
  } catch (err) {
    listEl.innerHTML = `<p class='text-red-600'>Gagal memuat data admin: ${err.message}</p>`;
  }
}

// Event Listeners Pencarian & Filter
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("globalSearchInput")?.addEventListener("input", renderFgDirectory);
  document.getElementById("categoryFilter")?.addEventListener("change", renderFgDirectory);
  loadFirestoreAlbums();
});
