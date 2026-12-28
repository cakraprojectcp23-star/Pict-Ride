<!DOCTYPE html>
<html lang="id" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PictRide — Editorial Motorsport Photography</title>
  <link rel="icon" type="image/png" href="app-icon.png" />
  <link rel="apple-touch-icon" href="app-icon.png" />
  <link rel="preconnect" href="https://googleapis.com" />
  <link rel="preconnect" href="https://gstatic.com" crossorigin />
  <link href="https://googleapis.com" rel="stylesheet" />
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <!-- TOP NAVIGATION -->
  <header class="navbar">
    <div class="nav-container">
      <a href="#" class="brand" onclick="switchTab('galleries'); return false;">
        <img src="app-icon.png" alt="PictRide" class="brand-icon" />
        <span class="brand-text">PICTRIDE</span>
      </a>

      <nav class="nav-links">
        <button class="nav-btn active" id="nav-galleries" onclick="switchTab('galleries')">Galleries</button>
        <button class="nav-btn" id="nav-photographers" onclick="switchTab('photographers')">Photographers</button>
        <button class="nav-btn" id="nav-about" onclick="switchTab('about')">About</button>
      </nav>

      <div class="nav-actions">
        <button class="theme-btn" id="themeToggle" onclick="toggleTheme()" title="Ganti Tema">◐</button>
        <button class="btn-studio" id="nav-studio" onclick="switchTab('studio')">Studio / Login</button>
      </div>
    </div>
  </header>

  <!-- VIEW 1: CLIENT GALLERIES (PIXIESET STYLE) -->
  <main id="view-galleries" class="view-section active">
    <section class="hero-editorial">
      <img src="banner-logo.png" alt="PictRide Banner" class="hero-banner-img" />
      <p class="hero-subtitle">EDITORIAL MOTORSPORT &amp; SUNMORI CLIENT GALLERIES</p>
      <div class="search-bar-wrap">
        <input type="text" id="searchInput" placeholder="Cari event, tanggal, atau nama fotografer..." oninput="filterCollections()" />
      </div>
    </section>

    <section class="container">
      <div id="publicCollectionsGrid" class="collections-grid">
        <div class="loading-state">Memuat galeri sesi terbaru...</div>
      </div>
    </section>
  </main>

  <!-- VIEW 2: FULL-BLEED CLIENT GALLERY READER (PIXIESET COLLECTION VIEW) -->
  <section id="view-reader" class="view-section">
    <div class="reader-hero" id="readerHero">
      <div class="reader-hero-overlay">
        <button class="btn-back-gallery" onclick="switchTab('galleries')">← Semua Galeri</button>
        <p class="reader-meta" id="readerDateMeta">28 DESEMBER 2026 • 06:30 - 09:30 WIB</p>
        <h1 class="reader-title" id="readerTitle">SUNMORI LEMBANG</h1>
        <p class="reader-fg" id="readerFgName">by Studio</p>
        <button class="btn-open-gallery" onclick="document.getElementById('readerStickyBar').scrollIntoView({behavior:'smooth'})">OPEN GALLERY</button>
      </div>
    </div>

    <div class="reader-sticky-bar" id="readerStickyBar">
      <div class="sticky-inner">
        <div class="set-tabs" id="readerSetTabs"></div>
        <div class="reader-tools">
          <span class="price-pill" id="readerPriceBadge">Full HD: Rp 20.000 / foto</span>
          <button class="btn-fav-cart" onclick="openSelectionModal()">
            ♡ Pilihan (<span id="favCountBadge">0</span>)
          </button>
        </div>
      </div>
    </div>

    <div class="container">
      <div id="readerPhotosGrid" class="masonry-grid"></div>
    </div>
  </section>

  <!-- VIEW 3: PHOTOGRAPHERS DIRECTORY -->
  <main id="view-photographers" class="view-section">
    <section class="section-header-editorial">
      <h1>Official Photographers</h1>
      <p>Direktori fotografer terverifikasi di ekosistem PictRide</p>
    </section>
    <section class="container">
      <div id="photographersGrid" class="fg-directory-grid"></div>
    </section>
  </main>

  <!-- VIEW 4: ABOUT PICTRIDE -->
  <main id="view-about" class="view-section">
    <section class="about-editorial container">
      <img src="banner-logo.png" alt="PictRide" class="about-logo" />
      <h1>Tentang PictRide</h1>
      <p class="about-lead">
        Website ini dikembangkan oleh <strong>Cakra Hikari</strong> dan dibuat khusus untuk membantu serta memberikan kenyamanan bagi para <strong>photographer Indonesia</strong> dalam menyajikan galeri liputan berkendara secara profesional.
      </p>
      <div class="about-cards">
        <div class="about-card">
          <h3>Galeri Terstruktur</h3>
          <p>Pengelompokan sesi berdasarkan tanggal dan rentang jam pemotretan memudahkan riders menemukan momen terbaiknya dengan cepat.</p>
        </div>
        <div class="about-card">
          <h3>Transaksi Langsung ke FG</h3>
          <p>Sistem pemilihan foto favorit langsung terhubung ke WhatsApp fotografer tanpa potongan perantara dengan standar harga HD mulai Rp 20.000.</p>
        </div>
        <div class="about-card">
          <h3>Ekosistem Terkurasi</h3>
          <p>Setiap akun fotografer diverifikasi oleh Admin untuk menjaga kualitas karya dan kepercayaan komunitas otomotif Indonesia.</p>
        </div>
      </div>
    </section>
  </main>

  <!-- VIEW 5: STUDIO & AUTH -->
  <main id="view-studio" class="view-section">
    <!-- AUTH BOX -->
    <div id="authContainer" class="auth-wrapper">
      <div class="auth-card">
        <img src="app-icon.png" alt="PictRide" class="auth-logo" />
        <h2 id="authHeading">Masuk ke PictRide</h2>
        <p class="auth-sub">Pilih peran akun untuk melanjutkan</p>

        <div class="role-selector">
          <button type="button" class="role-btn active" id="role-fg" onclick="selectRole('fg')">Photographer (FG)</button>
          <button type="button" class="role-btn" id="role-rider" onclick="selectRole('rider')">Riders</button>
        </div>

        <button type="button" class="btn-google" onclick="loginWithGoogle()">
          <span>G</span> Lanjutkan dengan Akun Google
        </button>

        <div class="divider"><span>atau gunakan email</span></div>

        <div id="registerExtraFields" style="display:none;">
          <input type="text" id="regName" placeholder="Nama Brand / Nama Lengkap" />
          <input type="tel" id="regWa" placeholder="Nomor WhatsApp (contoh: 628123456789)" />
          <input type="text" id="regIg" placeholder="Username Instagram (tanpa @)" />
        </div>

        <input type="email" id="authEmail" placeholder="Alamat Email" />
        <input type="password" id="authPassword" placeholder="Password (minimal 6 karakter)" />

        <p id="authFeedback" class="auth-feedback"></p>

        <button type="button" class="btn-primary-full" id="authSubmitBtn" onclick="submitEmailAuth()">Sign In</button>

        <p class="auth-toggle-text">
          <span id="authTogglePrompt">Belum punya akun?</span>
          <a href="#" onclick="toggleAuthMode(); return false;" id="authToggleLink">Daftar sekarang</a>
        </p>
      </div>
    </div>

    <!-- LOGGED IN DASHBOARD -->
    <div id="dashboardContainer" class="container" style="display:none;">
      <div class="studio-topbar">
        <div>
          <h2 id="dashUserName">Studio Dashboard</h2>
          <span class="status-badge" id="dashRoleBadge">STATUS</span>
        </div>
        <button class="btn-outline" onclick="logoutUser()">Keluar</button>
      </div>

      <!-- PENDING NOTICE FOR FG -->
      <div id="pendingNotice" class="pending-banner" style="display:none;">
        <h3>Akun Fotografer Menunggu Persetujuan Admin</h3>
        <p>Pendaftaran akun FG kamu sedang ditinjau oleh <strong>Cakra Hikari (Admin)</strong>. Setelah disetujui, kamu dapat langsung membuat Collection dan mengunggah foto.</p>
      </div>

      <!-- RIDER ACCOUNT NOTICE -->
      <div id="riderDashboard" class="rider-box" style="display:none;">
        <h3>Akun Riders Aktif</h3>
        <p>Kamu dapat menjelajahi seluruh galeri fotografer, menandai foto favorit dengan ikon hati (♡), dan langsung menghubungi FG untuk pemesanan file Full HD.</p>
        <button class="btn-primary" onclick="switchTab('galleries')">Jelajahi Galeri Foto</button>
      </div>

      <!-- FG & ADMIN WORKSPACE -->
      <div id="fgWorkspace" style="display:none;">
        <div class="studio-tabs">
          <button class="studio-tab active" id="stab-collections" onclick="switchStudioTab('collections')">Collections</button>
          <button class="studio-tab" id="stab-profile" onclick="switchStudioTab('profile')">Profile &amp; Bio</button>
          <button class="studio-tab" id="stab-admin" onclick="switchStudioTab('admin')" style="display:none;">👑 Admin Panel</button>
        </div>

        <!-- TAB A: COLLECTIONS (PIXIESET STYLE) -->
        <div id="spanel-collections" class="studio-panel active">
          <div id="collectionListView">
            <div class="panel-header">
              <h3>My Collections</h3>
              <button class="btn-primary" onclick="openNewCollectionModal()">+ New Collection</button>
            </div>
            <div id="myCollectionsGrid" class="collections-grid"></div>
          </div>

          <!-- COLLECTION EDITOR (SETS & PHOTO UPLOAD) -->
          <div id="collectionEditorView" style="display:none;">
            <div class="editor-header">
              <button class="btn-outline" onclick="closeCollectionEditor()">← Kembali ke Collections</button>
              <h3 id="editorColTitle">Judul Collection</h3>
              <button class="btn-danger-sm" onclick="deleteCurrentCollection()">Hapus Collection</button>
            </div>

            <div class="editor-layout">
              <aside class="editor-sidebar">
                <div class="sidebar-head">
                  <h4>Photo Sets (Sesi Jam)</h4>
