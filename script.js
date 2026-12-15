document.addEventListener("DOMContentLoaded", () => {
  initNavbar();

  const page = document.body.dataset.page;
  if (page === "studio") initStudioPage();
  if (page === "mitra") initMitraPage();
  if (page === "lacak") initLacakPage();
});

function formatRupiah(num) {
  return "Rp" + Number(num || 0).toLocaleString("id-ID");
}

function initNavbar() {
  const toggle = document.getElementById("navToggle");
  const links = document.getElementById("navLinks");
  if (toggle && links) {
    toggle.addEventListener("click", () => links.classList.toggle("open"));
  }
}

/* Kompres gambar sebelum dikirim ke API atau disimpan sebagai thumbnail agar cepat & tidak error batas ukuran */
function compressImage(fileOrDataUrl, maxWidth = 1024, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      resolve({
        dataUrl,
        base64: dataUrl.split(",")[1],
        mimeType: "image/jpeg"
      });
    };
    img.onerror = reject;

    if (typeof fileOrDataUrl === "string") {
      img.src = fileOrDataUrl;
    } else {
      const reader = new FileReader();
      reader.onload = (e) => (img.src = e.target.result);
      reader.onerror = reject;
      reader.readAsDataURL(fileOrDataUrl);
    }
  });
}

/* ---------- 1. AI STUDIO (studio.html) ---------- */
function initStudioPage() {
  const state = {
    basePrice: 55000,
    style: "Bebas sesuai perintah",
    stylePrice: 0,
    addons: [], // Array of { name, price, isCustom }
    originalDataUrl: null,
    imageBase64: null,
    imageMimeType: null,
    generatedImageUrl: null,
    tailorNote: ""
  };

  const uploadBox = document.getElementById("uploadBox");
  const photoUpload = document.getElementById("photoUpload");
  const uploadTitle = document.getElementById("uploadTitle");
  const uploadSub = document.getElementById("uploadSub");
  const clearPhotoBtn = document.getElementById("clearPhotoBtn");
  const designPrompt = document.getElementById("designPrompt");
  const customAddonInput = document.getElementById("customAddonInput");
  const addCustomAddonBtn = document.getElementById("addCustomAddonBtn");
  const activeAddonsList = document.getElementById("activeAddonsList");

  const stagePlaceholder = document.getElementById("stagePlaceholder");
  const stageLoading = document.getElementById("stageLoading");
  const resultImage = document.getElementById("resultImage");
  const viewSwitch = document.getElementById("viewSwitch");
  const aiErrorBox = document.getElementById("aiErrorBox");
  const aiResultMeta = document.getElementById("aiResultMeta");
  const aiTailorNote = document.getElementById("aiTailorNote");
  const downloadImgBtn = document.getElementById("downloadImgBtn");
  const generateAiBtn = document.getElementById("generateAiBtn");

  // Upload foto baju lama (dengan kompresi otomatis)
  uploadBox.addEventListener("click", () => photoUpload.click());
  photoUpload.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, 1024, 0.82);
      state.originalDataUrl = compressed.dataUrl;
      state.imageBase64 = compressed.base64;
      state.imageMimeType = compressed.mimeType;

      uploadTitle.textContent = `Foto dipilih: ${file.name}`;
      uploadSub.textContent = "Klik lagi jika ingin mengganti foto";
      clearPhotoBtn.classList.remove("hidden");

      if (!state.generatedImageUrl) {
        stagePlaceholder.classList.add("hidden");
        resultImage.src = state.originalDataUrl;
        resultImage.classList.remove("hidden");
      }
    } catch {
      alert("Gagal membaca file gambar. Coba gunakan file JPG atau PNG.");
    }
  });

  clearPhotoBtn.addEventListener("click", () => {
    state.originalDataUrl = null;
    state.imageBase64 = null;
    state.imageMimeType = null;
    photoUpload.value = "";
    uploadTitle.textContent = "Klik untuk unggah foto bajumu";
    uploadSub.textContent = "Boleh dilewati jika ingin membuat desain langsung dari teks";
    clearPhotoBtn.classList.add("hidden");
    viewSwitch.classList.add("hidden");

    if (!state.generatedImageUrl) {
      resultImage.classList.add("hidden");
      stagePlaceholder.classList.remove("hidden");
    }
  });

  // Tombol ide cepat prompt
  document.querySelectorAll(".hint-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      designPrompt.value = btn.dataset.prompt;
      designPrompt.focus();
    });
  });

  // Pilihan gaya potongan
  document.getElementById("styleChips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    document.querySelectorAll("#styleChips .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    state.style = chip.dataset.style;
    state.stylePrice = Number(chip.dataset.price);
    renderPricing();
  });

  // Pilihan add-on preset (multi-select, opsional)
  document.getElementById("addonPresetChips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    const name = chip.dataset.addon;
    const price = Number(chip.dataset.price);
    const existsIdx = state.addons.findIndex((a) => a.name === name);

    if (existsIdx >= 0) {
      state.addons.splice(existsIdx, 1);
      chip.classList.remove("active");
    } else {
      state.addons.push({ name, price, isCustom: false });
      chip.classList.add("active");
    }
    renderAddonsAndPrice();
  });

  // Tambah add-on bebas ketikan pengguna
  function addCustomAddon() {
    const val = customAddonInput.value.trim();
    if (!val) return;
    if (!state.addons.some((a) => a.name.toLowerCase() === val.toLowerCase())) {
      state.addons.push({ name: val, price: 15000, isCustom: true });
    }
    customAddonInput.value = "";
    renderAddonsAndPrice();
  }

  addCustomAddonBtn.addEventListener("click", addCustomAddon);
  customAddonInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addCustomAddon();
    }
  });

  activeAddonsList.addEventListener("click", (e) => {
    const removeBtn = e.target.closest("button[data-remove]");
    if (!removeBtn) return;
    const name = removeBtn.dataset.remove;
    state.addons = state.addons.filter((a) => a.name !== name);

    // Sinkronkan status active pada chip preset jika cocok
    document.querySelectorAll("#addonPresetChips .chip").forEach((c) => {
      if (c.dataset.addon === name) c.classList.remove("active");
    });
    renderAddonsAndPrice();
  });

  function renderAddonsAndPrice() {
    if (state.addons.length === 0) {
      activeAddonsList.classList.add("hidden");
      activeAddonsList.innerHTML = "";
    } else {
      activeAddonsList.classList.remove("hidden");
      activeAddonsList.innerHTML = state.addons
        .map(
          (a) => `
          <span class="addon-pill">
            ${a.name}
            <button type="button" data-remove="${a.name}" title="Hapus">✕</button>
          </span>`
        )
        .join("");
    }
    renderPricing();
  }

  function calculateTotals() {
    const addonTotal = state.addons.reduce((sum, a) => sum + a.price, 0);
    const subtotal = state.basePrice + state.stylePrice + addonTotal;
    const fee = Math.round(subtotal * 0.1);
    return { addonTotal, subtotal, fee, total: subtotal + fee };
  }

  function renderPricing() {
    const { addonTotal, fee, total } = calculateTotals();
    document.getElementById("priceBaseVal").textContent = formatRupiah(state.basePrice);
    document.getElementById("priceStyleVal").textContent = formatRupiah(state.stylePrice);
    document.getElementById("priceAddonLabel").textContent = `Add-On Tambahan (${state.addons.length})`;
    document.getElementById("priceAddonVal").textContent = formatRupiah(addonTotal);
    document.getElementById("priceFeeVal").textContent = formatRupiah(fee);
    document.getElementById("priceTotalVal").textContent = formatRupiah(total);
  }

  // Switch tampilan Hasil AI vs Foto Asli
  viewSwitch.addEventListener("click", (e) => {
    const btn = e.target.closest(".switch-btn");
    if (!btn) return;
    viewSwitch.querySelectorAll(".switch-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    resultImage.src = btn.dataset.view === "original" ? state.originalDataUrl : state.generatedImageUrl;
  });

  // Panggil Backend /api/generate untuk membuat gambar desain nyata
  generateAiBtn.addEventListener("click", async () => {
    const promptText = designPrompt.value.trim();
    if (!promptText && !state.imageBase64) {
      aiErrorBox.textContent = "Tulis dulu perintah desain yang kamu mau atau unggah foto bajumu.";
      aiErrorBox.classList.remove("hidden");
      designPrompt.focus();
      return;
    }

    aiErrorBox.classList.add("hidden");
    stagePlaceholder.classList.add("hidden");
    resultImage.classList.add("hidden");
    stageLoading.classList.remove("hidden");
    generateAiBtn.disabled = true;
    generateAiBtn.textContent = "Sedang Membuat Gambar...";

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptText,
          style: state.style,
          addons: state.addons.map((a) => a.name),
          imageBase64: state.imageBase64,
          imageMimeType: state.imageMimeType
        })
      });

      const data = await response.json();
      if (!response.ok || !data.success || !data.imageDataUrl) {
        throw new Error(data.error || "Gagal menghasilkan gambar dari AI.");
      }

      state.generatedImageUrl = data.imageDataUrl;
      state.tailorNote = data.tailorNote || "";

      resultImage.src = state.generatedImageUrl;
      resultImage.classList.remove("hidden");

      aiTailorNote.textContent = state.tailorNote;
      downloadImgBtn.href = state.generatedImageUrl;
      aiResultMeta.classList.remove("hidden");

      if (state.originalDataUrl) {
        viewSwitch.classList.remove("hidden");
        viewSwitch.querySelectorAll(".switch-btn").forEach((b) =>
          b.classList.toggle("active", b.dataset.view === "ai")
        );
      }
    } catch (err) {
      aiErrorBox.textContent = err.message;
      aiErrorBox.classList.remove("hidden");
      if (state.generatedImageUrl) {
        resultImage.src = state.generatedImageUrl;
        resultImage.classList.remove("hidden");
      } else if (state.originalDataUrl) {
        resultImage.src = state.originalDataUrl;
        resultImage.classList.remove("hidden");
      } else {
        stagePlaceholder.classList.remove("hidden");
      }
    } finally {
      stageLoading.classList.add("hidden");
      generateAiBtn.disabled = false;
      generateAiBtn.textContent = "✦ Generate Gambar Desain AI";
    }
  });

  // Simpan rancangan (termasuk thumbnail kecil) dan lanjut ke halaman Mitra
  document.getElementById("proceedToMitraBtn").addEventListener("click", async () => {
    const { total } = calculateTotals();
    let thumbDataUrl = null;

    const sourceImg = state.generatedImageUrl || state.originalDataUrl;
    if (sourceImg) {
      try {
        const small = await compressImage(sourceImg, 320, 0.7);
        thumbDataUrl = small.dataUrl;
      } catch {
        thumbDataUrl = null;
      }
    }

    const draft = {
      prompt: designPrompt.value.trim() || "Redesign sesuai foto & pilihan gaya",
      style: state.style,
      addons: state.addons.map((a) => a.name),
      tailorNote: state.tailorNote,
      thumbDataUrl,
      total
    };

    try {
      localStorage.setItem("bajuku_draft_order", JSON.stringify(draft));
    } catch {
      draft.thumbDataUrl = null;
      localStorage.setItem("bajuku_draft_order", JSON.stringify(draft));
    }
    window.location.href = "mitra.html";
  });

  renderPricing();
}

/* ---------- 2. MITRA JAHIT LOKAL (mitra.html) ---------- */
const MITRA_DATA = [
  {
    id: "m1",
    name: "Rumah Jahit Bu Sari",
    area: "Kec. Klojen · 1,2 km",
    rating: "4.9",
    estimate: "3–4 Hari Kerja",
    categories: ["denim", "casual"],
    tags: ["Redesign Denim", "Potongan Crop & Outer"],
    desc: "Berpengalaman 14 tahun merombak jaket, kemeja, dan celana denim menjadi siluet kasual modern."
  },
  {
    id: "m2",
    name: "Atelier Jahit Karya Malang",
    area: "Kec. Lowokwaru · 1,6 km",
    rating: "4.9",
    estimate: "3–4 Hari Kerja",
    categories: ["casual", "lokal"],
    tags: ["Redesign Bebas", "Aksen Batik & Tenun"],
    desc: "Menerima berbagai model permak modern, penambahan saku cargo, hingga kombinasi kain lokal sesuai permintaan."
  },
  {
    id: "m3",
    name: "Studio Permak & Custom Blimbing",
    area: "Kec. Blimbing · 2,3 km",
    rating: "4.8",
    estimate: "2–4 Hari Kerja",
    categories: ["casual", "denim"],
    tags: ["Outerwear & Rompi", "Ganti Resleting & Detail"],
    desc: "Pengerjaan cepat dan presisi untuk rompi, outer harian, serta perbaikan detail kancing dan resleting."
  },
  {
    id: "m4",
    name: "Jahit & Kriya Kain Sukun",
    area: "Kec. Sukun · 2,9 km",
    rating: "4.8",
    estimate: "3–5 Hari Kerja",
    categories: ["denim", "lokal"],
    tags: ["Tas Tote Upcycle", "Patchwork & Kombinasi Kain"],
    desc: "Spesialis mengubah pakaian bahan tebal menjadi tas jinjing, patchwork, dan kombinasi kain tekstil."
  }
];

function initMitraPage() {
  const grid = document.getElementById("mitraGrid");
  const filterBar = document.getElementById("mitraFilters");
  const draftBanner = document.getElementById("activeDraftBanner");
  const modal = document.getElementById("checkoutModal");
  const closeModalBtn = document.getElementById("closeModalBtn");
  const checkoutForm = document.getElementById("checkoutForm");

  let selectedMitra = null;
  const savedDraft = JSON.parse(localStorage.getItem("bajuku_draft_order") || "null");

  if (savedDraft) {
    draftBanner.classList.remove("hidden");
    const addonsText = savedDraft.addons?.length ? ` · Add-on: ${savedDraft.addons.join(", ")}` : "";
    document.getElementById("draftSummaryTitle").textContent = savedDraft.prompt.slice(0, 70);
    document.getElementById("draftSummaryMeta").textContent =
      `Gaya: ${savedDraft.style}${addonsText} · Total: ${formatRupiah(savedDraft.total)}`;

    if (savedDraft.thumbDataUrl) {
      const thumb = document.getElementById("draftThumb");
      thumb.src = savedDraft.thumbDataUrl;
      thumb.classList.remove("hidden");
    }
  }

  function renderMitra(filter) {
    const list =
      filter === "all"
        ? MITRA_DATA
        : MITRA_DATA.filter((m) => m.categories.includes(filter));

    grid.innerHTML = list
      .map(
        (m) => `
      <article class="card mitra-card">
        <div class="stack-16">
          <div class="label-row">
            <div>
              <h3>${m.name}</h3>
              <p class="mitra-meta">${m.area} · ${m.estimate}</p>
            </div>
            <span class="mitra-rating">★ ${m.rating}</span>
          </div>
          <p>${m.desc}</p>
          <div class="chip-wrap">
            ${m.tags.map((t) => `<span class="tag-navy">${t}</span>`).join("")}
          </div>
        </div>
        <button type="button" class="btn btn-maroon btn-full select-mitra-btn" data-id="${m.id}">
          Pilih Penjahit Ini
        </button>
      </article>`
      )
      .join("");
  }

  filterBar.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    filterBar.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    renderMitra(chip.dataset.filter);
  });

  grid.addEventListener("click", (e) => {
    const btn = e.target.closest(".select-mitra-btn");
    if (!btn) return;
    selectedMitra = MITRA_DATA.find((m) => m.id === btn.dataset.id);
    document.getElementById("modalMitraName").textContent = selectedMitra.name;
    document.getElementById("modalTotalPrice").textContent = savedDraft
      ? formatRupiah(savedDraft.total)
      : "Rp60.500 (Estimasi Dasar)";
    modal.classList.remove("hidden");
  });

  closeModalBtn.addEventListener("click", () => modal.classList.add("hidden"));
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("hidden");
  });

  checkoutForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const orders = JSON.parse(localStorage.getItem("bajuku_orders") || "[]");
    const newOrder = {
      id: "BJK-" + Math.floor(1000 + Math.random() * 9000),
      date: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }),
      customer: document.getElementById("custName").value.trim(),
      delivery: document.getElementById("deliveryMethod").value,
      mitra: selectedMitra.name,
      area: selectedMitra.area,
      prompt: savedDraft ? savedDraft.prompt : "Redesign kustom langsung bersama penjahit",
      details: savedDraft
        ? `Gaya: ${savedDraft.style}${savedDraft.addons?.length ? " · Add-on: " + savedDraft.addons.join(", ") : ""}`
        : "Konsultasi langsung dengan penjahit",
      thumbDataUrl: savedDraft ? savedDraft.thumbDataUrl : null,
      total: savedDraft ? savedDraft.total : 60500,
      step: 0
    };

    orders.unshift(newOrder);
    try {
      localStorage.setItem("bajuku_orders", JSON.stringify(orders));
    } catch {
      newOrder.thumbDataUrl = null;
      localStorage.setItem("bajuku_orders", JSON.stringify(orders));
    }
    localStorage.removeItem("bajuku_draft_order");
    window.location.href = "lacak.html";
  });

  renderMitra("all");
}

/* ---------- 3. LACAK PESANAN (lacak.html) ---------- */
const STEP_LABELS = [
  "1. Pesanan Diterima",
  "2. Pemotongan Pola",
  "3. Proses Penjahitan",
  "4. Selesai & Siap Kirim"
];

function initLacakPage() {
  const container = document.getElementById("ordersContainer");
  let orders = JSON.parse(localStorage.getItem("bajuku_orders") || "[]");

  if (orders.length === 0) {
    orders = [
      {
        id: "BJK-2026",
        date: "Hari ini",
        customer: "Aulia (Contoh Pesanan)",
        delivery: "Kurir Lokal Malang (Jemput & Antar)",
        mitra: "Rumah Jahit Bu Sari",
        area: "Kec. Klojen",
        prompt: "Ubah kemeja denim kebesaran menjadi jaket crop kasual dengan saku cargo",
        details: "Gaya: Potongan Crop / Boxy · Add-on: Saku Cargo",
        thumbDataUrl: null,
        total: 93500,
        step: 1
      }
    ];
    localStorage.setItem("bajuku_orders", JSON.stringify(orders));
  }

  function updateEcoStats() {
    const totalPoints = 60 + orders.length * 60;
    const savedKg = (orders.length * 0.75).toFixed(2);
    const savedWater = orders.length * 2100;
    const pct = Math.min(100, Math.round((totalPoints / 300) * 100));

    document.getElementById("ecoPointsDisplay").textContent = `${totalPoints} Poin`;
    document.getElementById("ecoKgDisplay").textContent = `${savedKg} kg`;
    document.getElementById("ecoWaterDisplay").textContent = `${savedWater.toLocaleString("id-ID")} L`;
    document.getElementById("ecoProgressFill").style.width = `${pct}%`;

    const remaining = Math.max(0, 300 - totalPoints);
    document.getElementById("ecoRankDisplay").textContent =
      remaining === 0
        ? "Selamat! Voucher diskon Rp20.000 sudah bisa diklaim."
        : `Kumpulkan ${remaining} poin lagi untuk voucher diskon Rp20.000`;
  }

  function renderOrders() {
    updateEcoStats();
    container.innerHTML = orders
      .map(
        (o, idx) => `
      <article class="card">
        <div class="order-head">
          <div class="order-left">
            ${o.thumbDataUrl ? `<img src="${o.thumbDataUrl}" class="draft-thumb" alt="Desain pesanan" />` : ""}
            <div>
              <span class="tag-maroon">${o.id}</span>
              <h3 style="margin-top:8px;">${o.prompt}</h3>
              <p class="mitra-meta">${o.details}</p>
              <p class="mitra-meta">Dijahit oleh: <strong>${o.mitra}</strong> (${o.area}) · ${o.delivery}</p>
            </div>
          </div>
          <div style="text-align:right; flex-shrink:0;">
            <small class="mitra-meta">${o.date}</small>
            <div style="font-size:1.1rem; font-weight:700; color:var(--maroon);">${formatRupiah(o.total)}</div>
          </div>
        </div>

        <div class="stepper">
          ${STEP_LABELS.map((label, sIdx) => {
            const cls = sIdx < o.step ? "done" : sIdx === o.step ? "current" : "";
            return `<div class="step-item ${cls}">${label}</div>`;
          }).join("")}
        </div>

        <div class="label-row">
          <small class="mitra-meta">Pemesan: ${o.customer}</small>
          <button type="button" class="btn btn-navy-outline btn-sm advance-step-btn" data-index="${idx}">
            ${o.step < 3 ? "Simulasikan Tahap Berikutnya →" : "✓ Selesai (Ulangi Simulasi)"}
          </button>
        </div>
      </article>`
      )
      .join("");
  }

  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".advance-step-btn");
    if (!btn) return;
    const idx = Number(btn.dataset.index);
    orders[idx].step = orders[idx].step < 3 ? orders[idx].step + 1 : 0;
    localStorage.setItem("bajuku_orders", JSON.stringify(orders));
    renderOrders();
  });

  renderOrders();
}