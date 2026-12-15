document.addEventListener("DOMContentLoaded", () => {
  initNavbar();

  const page = document.body.dataset.page;
  if (page === "home") initHomePage();
  if (page === "studio") initStudioPage();
  if (page === "mitra") initMitraPage();
  if (page === "lacak") initLacakPage();
});

/* ---------- HELPERS ---------- */
function formatRupiah(num) {
  return "Rp" + Number(num || 0).toLocaleString("id-ID");
}

function initNavbar() {
  const toggle = document.getElementById("navToggle");
  const links = document.getElementById("navLinks");
  if (toggle && links) {
    toggle.addEventListener("click", () => {
      links.classList.toggle("open");
    });
  }
}

/* ---------- 1. BERANDA (index.html) ---------- */
function initHomePage() {
  const toggleGroup = document.getElementById("heroToggle");
  const afterDetails = document.getElementById("heroAfterDetails");
  const caption = document.getElementById("heroCaption");
  if (!toggleGroup) return;

  toggleGroup.addEventListener("click", (e) => {
    const btn = e.target.closest(".toggle-btn");
    if (!btn) return;

    toggleGroup.querySelectorAll(".toggle-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    if (btn.dataset.state === "before") {
      afterDetails.classList.add("hidden");
      caption.innerHTML =
        "<strong>Kemeja Denim Kebesaran (Baju Lama)</strong><p>Pakaian lama menumpuk di lemari karena potongannya terasa kebesaran dan membosankan.</p>";
    } else {
      afterDetails.classList.remove("hidden");
      caption.innerHTML =
        "<strong>Cropped Denim Outer + Perca Batik Malangan &amp; Tenun</strong><p>Kemeja denim kebesaran dirombak menjadi outer potongan crop dengan kerah tenun dan panel perca batik perajin lokal.</p>";
    }
  });
}

/* ---------- 2. AI REDESIGN STUDIO (studio.html) ---------- */
const SILHOUETTE_PATHS = {
  cropped: "M95 55 L130 40 Q160 55 190 40 L225 55 L275 110 L245 142 L222 120 L222 215 L98 215 L98 120 L75 142 L45 110 Z",
  surjan: "M95 55 L130 40 L160 65 L190 40 L225 55 L275 110 L245 142 L222 120 L222 238 L98 238 L98 120 L75 142 L45 110 Z",
  vest: "M108 52 L134 40 Q160 56 186 40 L212 52 L224 115 L224 235 L96 235 L96 115 Z",
  tote: "M98 95 L222 95 L232 248 L88 248 Z"
};

function initStudioPage() {
  const state = {
    itemName: "Kemeja Denim Kebesaran",
    basePrice: 55000,
    garmentColor: "#1E324A",
    styleLabel: "Boxy Cropped Outer",
    shapeKey: "cropped",
    stylePrice: 15000,
    wastraType: "pocket",
    wastraLabel: "Saku Perca Batik Malangan",
    wastraPrice: 18000,
    hasUploadedPhoto: false,
    imageBase64: null,
    imageMimeType: null,
    note: "",
    aiResult: null
  };

  const uploadBox = document.getElementById("uploadBox");
  const photoUpload = document.getElementById("photoUpload");
  const uploadFileName = document.getElementById("uploadFileName");
  const uploadedImgPreview = document.getElementById("uploadedImgPreview");
  const studioGarmentSvg = document.getElementById("studioGarmentSvg");
  const photoOverlayChips = document.getElementById("photoOverlayChips");
  const redesignSelect = document.getElementById("redesignStyle");

  // Support query param ?style=surjan from homepage
  const params = new URLSearchParams(window.location.search);
  if (params.get("style") === "surjan") {
    redesignSelect.selectedIndex = 1;
    state.styleLabel = redesignSelect.value;
    state.shapeKey = "surjan";
    state.stylePrice = 25000;
  }

  // Upload foto baju lama
  uploadBox.addEventListener("click", () => photoUpload.click());
  photoUpload.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    uploadFileName.textContent = `Foto siap dianalisis AI: ${file.name}`;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      uploadedImgPreview.src = dataUrl;
      uploadedImgPreview.classList.remove("hidden");
      studioGarmentSvg.classList.add("hidden");
      photoOverlayChips.classList.remove("hidden");

      state.hasUploadedPhoto = true;
      state.imageMimeType = file.type || "image/jpeg";
      state.imageBase64 = dataUrl.split(",")[1];
      state.itemName = `Foto Baju (${file.name.slice(0, 18)})`;
      renderStudio();
    };
    reader.readAsDataURL(file);
  });

  // Preset baju lama
  document.getElementById("upcyclePresetList").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    document.querySelectorAll("#upcyclePresetList .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    state.hasUploadedPhoto = false;
    state.imageBase64 = null;
    state.imageMimeType = null;
    uploadedImgPreview.classList.add("hidden");
    studioGarmentSvg.classList.remove("hidden");
    photoOverlayChips.classList.add("hidden");
    state.itemName = chip.dataset.item;
    state.basePrice = Number(chip.dataset.base);
    state.garmentColor = chip.dataset.color;
    renderStudio();
  });

  // Siluet Redesign
  redesignSelect.addEventListener("change", (e) => {
    const opt = e.target.selectedOptions[0];
    state.styleLabel = e.target.value;
    state.shapeKey = opt.dataset.shape || "cropped";
    state.stylePrice = Number(opt.dataset.price);
    renderStudio();
  });

  // Add-on Perca Wastra Lokal
  document.getElementById("wastraOptions").addEventListener("change", (e) => {
    if (e.target.name !== "wastra") return;
    document.querySelectorAll("#wastraOptions .radio-card").forEach((c) => c.classList.remove("active"));
    e.target.closest(".radio-card").classList.add("active");
    state.wastraType = e.target.value;
    state.wastraLabel = e.target.dataset.label;
    state.wastraPrice = Number(e.target.dataset.price);
    renderStudio();
  });

  document.getElementById("customNote").addEventListener("input", (e) => {
    state.note = e.target.value.trim();
  });

  // Panggilan Real AI ke /api/generate
  const generateBtn = document.getElementById("generateAiBtn");
  const canvasStage = document.getElementById("canvasStage");
  const aiStatusText = document.getElementById("aiStatusText");

  generateBtn.addEventListener("click", async () => {
    canvasStage.classList.add("scanning");
    aiStatusText.textContent = "AI sedang merancang pola & analisis kain...";
    generateBtn.disabled = true;
    generateBtn.textContent = "Memproses Redesign AI...";

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemName: state.itemName,
          garmentColor: state.garmentColor,
          styleLabel: state.styleLabel,
          wastraLabel: state.wastraLabel,
          note: state.note,
          imageBase64: state.imageBase64,
          imageMimeType: state.imageMimeType
        })
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Gagal terhubung ke server AI");
      }

      state.aiResult = data.result;
      displayAiResult(data.result, "Gemini Vision AI");
      aiStatusText.textContent = "✓ Rancangan AI Siap";
    } catch (err) {
      const fallbackResult = {
        garmentAnalysis: `Serat kain pada ${state.itemName} sangat ideal dibongkar dan dibentuk ulang menjadi ${state.styleLabel} karena strukturnya kokoh menahan sambungan patchwork.`,
        tailorSteps: [
          `Bongkar jahitan sisi dan bentuk pola ${state.styleLabel} dengan kampuh 1,5 cm.`,
          state.wastraType !== "none"
            ? `Potong limbah perca wastra (${state.wastraLabel}) sesuai pola dan jahit tindas ganda agar menyatu rapi.`
            : "Rapikan bagian kelim bawah dengan obras padat dan setik jarum tunggal.",
          "Pasang label kain 'Dirumat Oleh...' di bagian dalam kerah dan kemas dalam kantong perca."
        ],
        localWisdomStory:
          "Menghidupkan filosofi Ngrumat sekaligus menyerap perca sisa produksi perajin Batik Malangan & Tenun lokal.",
        ecoImpact: "Menyelamatkan ±0,75 kg limbah tekstil & menghemat ±2.100 liter air bersih.",
        extraSvgElements: ""
      };
      state.aiResult = fallbackResult;
      displayAiResult(fallbackResult, "Mode Offline Fallback");
      aiStatusText.textContent = "✓ Panduan Jahit Siap";
      console.warn("Info AI:", err.message);
    } finally {
      canvasStage.classList.remove("scanning");
      generateBtn.disabled = false;
      generateBtn.textContent = "✦ Generate Redesign AI & Panduan Jahit";
      renderStudio();
    }
  });

  function displayAiResult(res, engineLabel) {
    const card = document.getElementById("aiResultCard");
    card.classList.remove("hidden");
    document.getElementById("aiEngineBadge").textContent = engineLabel;
    document.getElementById("aiAnalysisText").textContent = res.garmentAnalysis || "";
    document.getElementById("aiWisdomStory").textContent = "❖ " + (res.localWisdomStory || "");
    document.getElementById("aiEcoImpactTag").textContent = "🌱 " + (res.ecoImpact || "");

    const stepsList = document.getElementById("aiTailorStepsList");
    stepsList.innerHTML = (res.tailorSteps || []).map((step) => `<li>${step}</li>`).join("");

    const customLayer = document.getElementById("aiCustomLayer");
    if (customLayer) {
      customLayer.innerHTML = res.extraSvgElements || "";
    }
  }

  document.getElementById("proceedToMitraBtn").addEventListener("click", () => {
    const subtotal = state.basePrice + state.stylePrice + state.wastraPrice;
    const fee = Math.round(subtotal * 0.1);
    const total = subtotal + fee;

    const draft = {
      ...state,
      imageBase64: null,
      subtotal,
      fee,
      total
    };
    localStorage.setItem("bajuku_draft_order", JSON.stringify(draft));
    window.location.href = "mitra.html";
  });

  function renderStudio() {
    document.getElementById("previewShapeBadge").textContent = `Siluet: ${state.styleLabel}`;

    const svgBody = document.getElementById("svgBody");
    svgBody.setAttribute("d", SILHOUETTE_PATHS[state.shapeKey] || SILHOUETTE_PATHS.cropped);
    svgBody.setAttribute("fill", state.garmentColor);

    // Shape-specific visual cues
    document.getElementById("svgToteHandles").classList.toggle("hidden", state.shapeKey !== "tote");
    document.getElementById("svgSurjanWrap").classList.toggle("hidden", state.shapeKey !== "surjan");
    document.getElementById("svgCroppedHem").classList.toggle("hidden", state.shapeKey !== "cropped");

    // Wastra overlays
    document.getElementById("svgWastraPocket").classList.toggle("hidden", state.wastraType !== "pocket");
    document.getElementById("svgWastraCollar").classList.toggle("hidden", state.wastraType !== "collar" || state.shapeKey === "tote");
    document.getElementById("svgWastraPanel").classList.toggle("hidden", state.wastraType !== "panel");
    document.getElementById("svgWastraElbow").classList.toggle("hidden", state.wastraType !== "elbow" || state.shapeKey === "vest" || state.shapeKey === "tote");

    if (state.hasUploadedPhoto) {
      photoOverlayChips.innerHTML = `
        <span>${state.styleLabel}</span>
        <span>${state.wastraLabel}</span>
      `;
    }

    document.getElementById("techpackList").innerHTML = `
      <li><strong>Baju Lama Asal:</strong> ${state.itemName}</li>
      <li><strong>Siluet Redesign:</strong> ${state.styleLabel}</li>
      <li><strong>Perca Wastra Lokal:</strong> ${state.wastraLabel}</li>
      <li><strong>Kemasan:</strong> Kantong Perca Reusable + Label "Dirumat Oleh..."</li>
    `;

    const subtotal = state.basePrice + state.stylePrice + state.wastraPrice;
    const fee = Math.round(subtotal * 0.1);
    const total = subtotal + fee;

    document.getElementById("priceBaseVal").textContent = formatRupiah(state.basePrice);
    document.getElementById("priceStyleVal").textContent = formatRupiah(state.stylePrice);
    document.getElementById("priceWastraVal").textContent = formatRupiah(state.wastraPrice);
    document.getElementById("priceFeeVal").textContent = formatRupiah(fee);
    document.getElementById("priceTotalVal").textContent = formatRupiah(total);
  }

  renderStudio();
}

/* ---------- 3. MAKER LOKAL MALANG (mitra.html) ---------- */
const MITRA_DATA = [
  {
    id: "m1",
    name: "Atelier Ngrumat Bu Sari",
    area: "Kec. Klojen · 1,2 km",
    rating: "4.9",
    estimate: "3–4 Hari Kerja",
    categories: ["denim", "wastra"],
    tags: ["Spesialis Upcycle Denim", "Perca Batik Malangan"],
    desc: "14 tahun pengalaman merombak kemeja & jaket lama dengan sambungan perca Batik Malangan yang rapi dan kuat."
  },
  {
    id: "m2",
    name: "Rumah Wastra & Perca Karya",
    area: "Kec. Blimbing · 2,1 km",
    rating: "4.9",
    estimate: "3–5 Hari Kerja",
    categories: ["wastra", "nusantara"],
    tags: ["Zero-Waste Wastra", "Tenun & Batik Perca"],
    desc: "Bermitra langsung dengan perajin batik Malang untuk mengolah limbah potongan wastra menjadi panel pakaian modern."
  },
  {
    id: "m3",
    name: "Jahit Nusantara Kontemporer",
    area: "Kec. Lowokwaru · 1,7 km",
    rating: "4.8",
    estimate: "4–5 Hari Kerja",
    categories: ["nusantara", "wastra"],
    tags: ["Siluet Surjan & Kebaya Modern", "Cropped Outer"],
    desc: "Spesialis pola outer kontemporer beraksen kerah surjan/kutubaru yang kasual dipakai anak muda."
  },
  {
    id: "m4",
    name: "Kriya Jahit & Tas Perca Sukun",
    area: "Kec. Sukun · 2,9 km",
    rating: "4.8",
    estimate: "3–4 Hari Kerja",
    categories: ["denim", "wastra"],
    tags: ["Upcycled Tote Bag", "Patchwork Jeans"],
    desc: "Mengubah celana jeans dan jaket tebal menjadi utility vest maupun tas jinjing harian berlapis kain perca."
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
    document.getElementById("draftSummaryTitle").textContent =
      `${savedDraft.itemName} → ${savedDraft.styleLabel} (${savedDraft.wastraLabel})`;
    document.getElementById("draftSummaryMeta").textContent =
      `Estimasi Total (termasuk biaya layanan 10%): ${formatRupiah(savedDraft.total)}`;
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
        <div>
          <div class="mitra-top">
            <div>
              <h3>${m.name}</h3>
              <p class="mitra-meta">${m.area} · Estimasi ${m.estimate}</p>
            </div>
            <span class="mitra-rating">★ ${m.rating}</span>
          </div>
          <p class="mt-12" style="color: var(--muted); font-size: 0.9rem;">${m.desc}</p>
          <div class="mitra-tags mt-12">
            ${m.tags.map((t) => `<span class="tag-navy">${t}</span>`).join("")}
          </div>
        </div>
        <button type="button" class="btn btn-maroon btn-full select-mitra-btn" data-id="${m.id}">
          Dirumat oleh Maker Ini
        </button>
      </article>
    `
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
      : "Rp96.800 (Estimasi Dasar)";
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
      id: "NGR-" + Math.floor(1000 + Math.random() * 9000),
      date: new Date().toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }),
      customer: document.getElementById("custName").value.trim(),
      delivery: document.getElementById("deliveryMethod").value,
      mitra: selectedMitra.name,
      area: selectedMitra.area,
      item: savedDraft ? savedDraft.itemName : "Kemeja Denim Kebesaran",
      details: savedDraft
        ? `${savedDraft.styleLabel} · ${savedDraft.wastraLabel}`
        : "Boxy Cropped Outer · Saku Perca Batik Malangan",
      total: savedDraft ? savedDraft.total : 96800,
      step: 0
    };

    orders.unshift(newOrder);
    localStorage.setItem("bajuku_orders", JSON.stringify(orders));
    localStorage.removeItem("bajuku_draft_order");
    window.location.href = "lacak.html";
  });

  renderMitra("all");
}

/* ---------- 4. LACAK & CAP NGRUMAT (lacak.html) ---------- */
const STEP_LABELS = [
  "1. Baju Lama & Tech-Pack Diterima",
  "2. Bongkar Pola & Pilih Perca Wastra",
  "3. Proses Jahit Redesign",
  "4. Pasang Label & Kemas Kantong Perca"
];

function initLacakPage() {
  const container = document.getElementById("ordersContainer");
  let orders = JSON.parse(localStorage.getItem("bajuku_orders") || "[]");

  if (orders.length === 0) {
    orders = [
      {
        id: "NGR-2026",
        date: "Hari ini",
        customer: "Aulia (Contoh Demo)",
        delivery: "Kurir Lokal Malang (Pick-up & Antar Kantong Perca)",
        mitra: "Atelier Ngrumat Bu Sari",
        area: "Kec. Klojen",
        item: "Kemeja Denim Kebesaran",
        details: "Modern Surjan / Kebaya Cut Outer · Kerah & Lis Tenun Lokal",
        total: 115500,
        step: 1
      }
    ];
    localStorage.setItem("bajuku_orders", JSON.stringify(orders));
  }

  function updateEcoStats() {
    const totalPoints = 120 + orders.length * 60;
    const savedKg = (0.75 + orders.length * 0.75).toFixed(2);
    const savedWater = 2100 + orders.length * 2100;
    const pct = Math.min(100, Math.round((totalPoints / 300) * 100));

    document.getElementById("ecoPointsDisplay").textContent = `${totalPoints} Poin`;
    document.getElementById("ecoKgDisplay").textContent = `${savedKg} kg`;
    document.getElementById("ecoWaterDisplay").textContent = `${savedWater.toLocaleString("id-ID")} L`;
    document.getElementById("ecoProgressFill").style.width = `${pct}%`;

    const remaining = Math.max(0, 300 - totalPoints);
    document.getElementById("ecoRankDisplay").textContent =
      remaining === 0
        ? "Level: Duta Ngrumat · Voucher Wastra Rp20.000 sudah bisa diklaim!"
        : `Level: Penggerak Ngrumat · Sisa ${remaining} poin menuju Voucher Wastra Rp20.000`;
  }

  function renderOrders() {
    updateEcoStats();
    container.innerHTML = orders
      .map(
        (o, idx) => `
      <article class="card">
        <div class="order-head">
          <div>
            <span class="tag-maroon">${o.id}</span>
            <span class="tag-navy">Zero-Waste Redesign</span>
            <h3 class="mt-12">${o.item}</h3>
            <p class="mitra-meta">${o.details}</p>
            <div class="hangtag-strip">
              ❖ Label Fisik: "Dirumat oleh ${o.mitra} (${o.area})" · Kemasan Kantong Perca
            </div>
          </div>
          <div style="text-align: right;">
            <small style="color: var(--muted);">${o.date}</small>
            <div style="font-size: 1.15rem; font-weight: 700; color: var(--maroon);">${formatRupiah(o.total)}</div>
          </div>
        </div>

        <div class="stepper">
          ${STEP_LABELS.map((label, sIdx) => {
            const cls = sIdx < o.step ? "done" : sIdx === o.step ? "current" : "";
            return `<div class="step-item ${cls}">${label}</div>`;
          }).join("")}
        </div>

        <div class="label-row">
          <small style="color: var(--muted);">Pemesan: ${o.customer} · ${o.delivery}</small>
          <button type="button" class="btn btn-navy-outline btn-sm advance-step-btn" data-index="${idx}">
            ${o.step < 3 ? "Simulasikan Progres Berikutnya →" : "✓ Selesai Dirumat (Ulangi Simulasi)"}
          </button>
        </div>
      </article>
    `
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