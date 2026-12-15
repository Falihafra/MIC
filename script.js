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
        "<strong>Kemeja Denim Kebesaran (Sebelum)</strong><p>Baju lama jarang dipakai di lemari karena modelnya terasa kaku dan kurang pas.</p>";
    } else {
      afterDetails.classList.remove("hidden");
      caption.innerHTML =
        "<strong>Cropped Denim Jacket + Perca Batik Malangan</strong><p>Hasil ubahan kemeja denim lama dengan potongan crop, saku perca wastra, &amp; sablon Teratai minimalis.</p>";
    }
  });
}

/* ---------- 2. AI STUDIO (studio.html — Real Gemini AI Integration) ---------- */
function initStudioPage() {
  const state = {
    mode: "upcycle",
    itemName: "Kemeja Denim Kebesaran",
    basePrice: 55000,
    garmentColor: "#1E324A",
    styleLabel: "Boxy Cropped Fit",
    stylePrice: 15000,
    size: "M",
    wastraType: "none",
    wastraLabel: "Tanpa Perca Wastra",
    wastraPrice: 0,
    sablonType: "none",
    sablonLabel: "Tanpa Sablon",
    sablonPrice: 0,
    inkColor: "#6B1D2A",
    inkName: "Maroon Burgundy",
    hasUploadedPhoto: false,
    imageBase64: null,
    imageMimeType: null,
    note: "",
    aiResult: null
  };

  const params = new URLSearchParams(window.location.search);
  const initialMode = params.get("mode") === "baru" ? "baru" : "upcycle";

  const modeTabs = document.querySelectorAll(".mode-tab");
  const panelUpcycle = document.getElementById("panelUpcycle");
  const panelBaru = document.getElementById("panelBaru");
  const previewModeBadge = document.getElementById("previewModeBadge");
  const uploadBox = document.getElementById("uploadBox");
  const photoUpload = document.getElementById("photoUpload");
  const uploadFileName = document.getElementById("uploadFileName");
  const uploadedImgPreview = document.getElementById("uploadedImgPreview");
  const studioGarmentSvg = document.getElementById("studioGarmentSvg");
  const photoOverlayChips = document.getElementById("photoOverlayChips");

  function setMode(mode) {
    state.mode = mode;
    modeTabs.forEach((t) => t.classList.toggle("active", t.dataset.mode === mode));

    if (mode === "upcycle") {
      panelUpcycle.classList.remove("hidden");
      panelBaru.classList.add("hidden");
      previewModeBadge.textContent = "Mode: Upcycle Baju Lama";

      const activePreset = document.querySelector("#upcyclePresetList .chip.active");
      state.itemName = activePreset.dataset.item;
      state.basePrice = Number(activePreset.dataset.base);
      state.garmentColor = activePreset.dataset.color;

      const styleSel = document.getElementById("redesignStyle");
      state.styleLabel = styleSel.value;
      state.stylePrice = Number(styleSel.selectedOptions[0].dataset.price);
    } else {
      panelUpcycle.classList.add("hidden");
      panelBaru.classList.remove("hidden");
      previewModeBadge.textContent = "Mode: Custom Baju Baru";

      state.hasUploadedPhoto = false;
      state.imageBase64 = null;
      state.imageMimeType = null;
      uploadedImgPreview.classList.add("hidden");
      studioGarmentSvg.classList.remove("hidden");
      photoOverlayChips.classList.add("hidden");

      const activeNew = document.querySelector("#newApparelList .chip.active");
      state.itemName = activeNew.dataset.item;
      state.basePrice = Number(activeNew.dataset.base);
      state.garmentColor = document.getElementById("newColorSelect").value;
      state.size = document.getElementById("newSizeSelect").value;
      state.styleLabel = `Blank Baru (Ukuran ${state.size})`;
      state.stylePrice = 0;
    }
    renderStudio();
  }

  modeTabs.forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });

  // Upload foto + simpan Base64 untuk dikirim ke Gemini Vision API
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

  document.getElementById("redesignStyle").addEventListener("change", (e) => {
    state.styleLabel = e.target.value;
    state.stylePrice = Number(e.target.selectedOptions[0].dataset.price);
    renderStudio();
  });

  document.getElementById("newApparelList").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    document.querySelectorAll("#newApparelList .chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    state.itemName = chip.dataset.item;
    state.basePrice = Number(chip.dataset.base);
    document.getElementById("newColorSelect").value =
      ["#F6F1E7", "#1E324A", "#6B1D2A"].includes(chip.dataset.color) ? chip.dataset.color : "#F6F1E7";
    state.garmentColor = document.getElementById("newColorSelect").value;
    renderStudio();
  });

  document.getElementById("newColorSelect").addEventListener("change", (e) => {
    state.garmentColor = e.target.value;
    renderStudio();
  });

  document.getElementById("newSizeSelect").addEventListener("change", (e) => {
    state.size = e.target.value;
    state.styleLabel = `Blank Baru (Ukuran ${state.size})`;
    renderStudio();
  });

  document.getElementById("wastraOptions").addEventListener("change", (e) => {
    if (e.target.name !== "wastra") return;
    document.querySelectorAll("#wastraOptions .radio-card").forEach((c) => c.classList.remove("active"));
    e.target.closest(".radio-card").classList.add("active");
    state.wastraType = e.target.value;
    state.wastraLabel = e.target.dataset.label;
    state.wastraPrice = Number(e.target.dataset.price);
    renderStudio();
  });

  document.getElementById("sablonOptions").addEventListener("change", (e) => {
    if (e.target.name !== "sablon") return;
    document.querySelectorAll("#sablonOptions .radio-card").forEach((c) => c.classList.remove("active"));
    e.target.closest(".radio-card").classList.add("active");
    state.sablonType = e.target.value;
    state.sablonLabel = e.target.dataset.label;
    state.sablonPrice = Number(e.target.dataset.price);
    renderStudio();
  });

  document.querySelectorAll(".ink-dot").forEach((dot) => {
    dot.addEventListener("click", () => {
      document.querySelectorAll(".ink-dot").forEach((d) => d.classList.remove("active"));
      dot.classList.add("active");
      state.inkColor = dot.dataset.ink;
      state.inkName = dot.dataset.inkName;
      document.getElementById("inkNameLabel").textContent = state.inkName;
      renderStudio();
    });
  });

  document.getElementById("customNote").addEventListener("input", (e) => {
    state.note = e.target.value.trim();
  });

  // Panggilan Real AI ke Backend Vercel (/api/generate)
  const generateBtn = document.getElementById("generateAiBtn");
  const canvasStage = document.getElementById("canvasStage");
  const aiStatusText = document.getElementById("aiStatusText");

  generateBtn.addEventListener("click", async () => {
    canvasStage.classList.add("scanning");
    aiStatusText.textContent = "AI sedang menganalisis & menyusun desain...";
    generateBtn.disabled = true;
    generateBtn.textContent = "Memproses AI...";

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: state.mode,
          itemName: state.itemName,
          garmentColor: state.garmentColor,
          styleLabel: state.styleLabel,
          wastraLabel: state.wastraLabel,
          sablonLabel: state.sablonLabel,
          inkName: state.inkName,
          inkColor: state.inkColor,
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
      aiStatusText.textContent = "✓ Berhasil Di-generate AI";
    } catch (err) {
      // Fallback otomatis jika dijalankan lokal tanpa Vercel atau API key belum diisi
      const fallbackResult = {
        garmentAnalysis: `Item ${state.itemName} cocok dipadukan dengan pola ${state.styleLabel}. Karakteristik kain mendukung jahitan aplikasi perca maupun sablon monokrom tanpa merusak serat.`,
        tailorSteps: [
          `Ukur dan tandai garis pola ${state.styleLabel} dengan toleransi kampuh 1,5 cm.`,
          state.wastraType !== "none"
            ? `Tempelkan ${state.wastraLabel} menggunakan teknik setik tindas ganda benang senada.`
            : "Rapikan bagian kelim dan sambungan bahu dengan obras rapat.",
          state.sablonType !== "none"
            ? `Cetak grafis ${state.sablonLabel} dengan tinta ${state.inkName} dan curing suhu 160°C.`
            : "Lakukan steam akhir dan pengecekan kualitas jahitan."
        ],
        placementAdvice: "Rekomendasi terbaik: tempatkan aksen kontras di area dada/punggung agar siluet terlihat proporsional.",
        ecoImpact:
          state.mode === "upcycle"
            ? "Estimasi menyelamatkan ±0,7 kg limbah tekstil & menghemat ±1.900 liter air."
            : "Memanfaatkan perca zero-waste lokal & produksi tanpa stok berlebih.",
        extraSvgElements: ""
      };
      state.aiResult = fallbackResult;
      displayAiResult(fallbackResult, "Mode Offline Fallback");
      aiStatusText.textContent = "✓ Tech-Pack Siap";
      console.warn("Info AI:", err.message);
    } finally {
      canvasStage.classList.remove("scanning");
      generateBtn.disabled = false;
      generateBtn.textContent = "✦ Generate Desain & Analisis AI";
      renderStudio();
    }
  });

  function displayAiResult(res, engineLabel) {
    const card = document.getElementById("aiResultCard");
    card.classList.remove("hidden");
    document.getElementById("aiEngineBadge").textContent = engineLabel;
    document.getElementById("aiAnalysisText").textContent = res.garmentAnalysis || "";
    document.getElementById("aiPlacementAdvice").textContent = "💡 " + (res.placementAdvice || "");
    document.getElementById("aiEcoImpactTag").textContent = "🌱 " + (res.ecoImpact || "");

    const stepsList = document.getElementById("aiTailorStepsList");
    stepsList.innerHTML = (res.tailorSteps || [])
      .map((step) => `<li>${step}</li>`)
      .join("");

    const customLayer = document.getElementById("aiCustomLayer");
    if (customLayer) {
      customLayer.innerHTML = res.extraSvgElements || "";
    }
  }

  document.getElementById("proceedToMitraBtn").addEventListener("click", () => {
    const subtotal = state.basePrice + state.stylePrice + state.wastraPrice + state.sablonPrice;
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
    document.getElementById("svgBody").setAttribute("fill", state.garmentColor);

    document.getElementById("svgWastraPocket").classList.toggle("hidden", state.wastraType !== "pocket");
    document.getElementById("svgWastraCollar").classList.toggle("hidden", state.wastraType !== "collar");
    document.getElementById("svgWastraElbow").classList.toggle("hidden", state.wastraType !== "elbow");

    const topeng = document.getElementById("sablonTopeng");
    const teratai = document.getElementById("sablonTeratai");
    const aksara = document.getElementById("sablonAksara");

    topeng.classList.toggle("hidden", state.sablonType !== "topeng");
    teratai.classList.toggle("hidden", state.sablonType !== "teratai");
    aksara.classList.toggle("hidden", state.sablonType !== "aksara");

    topeng.setAttribute("stroke", state.inkColor);
    teratai.setAttribute("stroke", state.inkColor);
    aksara.setAttribute("fill", state.inkColor);

    if (state.hasUploadedPhoto) {
      photoOverlayChips.innerHTML = `
        <span>${state.styleLabel}</span>
        <span>${state.wastraLabel}</span>
        <span>${state.sablonType === "none" ? "Tanpa Sablon" : state.sablonLabel + " (" + state.inkName + ")"}</span>
      `;
    }

    document.getElementById("techpackList").innerHTML = `
      <li><strong>Mode &amp; Item:</strong> ${state.itemName} (${state.mode === "upcycle" ? "Upcycle" : "Baju Baru"})</li>
      <li><strong>Pola / Ukuran:</strong> ${state.styleLabel}</li>
      <li><strong>Perca Wastra:</strong> ${state.wastraLabel}</li>
      <li><strong>Sablon Neo-Nusantara:</strong> ${state.sablonLabel}${state.sablonType !== "none" ? " · Tinta " + state.inkName : ""}</li>
    `;

    const subtotal = state.basePrice + state.stylePrice + state.wastraPrice + state.sablonPrice;
    const fee = Math.round(subtotal * 0.1);
    const total = subtotal + fee;

    document.getElementById("priceBaseLabel").textContent =
      state.mode === "upcycle" ? "Jasa Jahit Dasar Upcycle" : "Harga Blank Apparel Baru";
    document.getElementById("priceBaseVal").textContent = formatRupiah(state.basePrice);
    document.getElementById("priceStyleVal").textContent = formatRupiah(state.stylePrice);
    document.getElementById("priceWastraVal").textContent = formatRupiah(state.wastraPrice);
    document.getElementById("priceSablonVal").textContent = formatRupiah(state.sablonPrice);
    document.getElementById("priceFeeVal").textContent = formatRupiah(fee);
    document.getElementById("priceTotalVal").textContent = formatRupiah(total);
  }

  setMode(initialMode);
}

/* ---------- 3. MITRA LOKAL (mitra.html) ---------- */
const MITRA_DATA = [
  {
    id: "m1",
    name: "Atelier Jahit Bu Sari",
    area: "Kec. Klojen · 1,2 km",
    rating: "4.9",
    estimate: "3–4 Hari Kerja",
    categories: ["upcycle", "wastra"],
    tags: ["Upcycle Denim", "Perca Batik Malangan"],
    desc: "Berpengalaman 14 tahun dalam permak modern, ubah siluet jaket/kemeja, dan jahit patchwork rapi."
  },
  {
    id: "m2",
    name: "Ngalam Ink & Screenprint Studio",
    area: "Kec. Lowokwaru · 1,8 km",
    rating: "4.9",
    estimate: "2–3 Hari Kerja",
    categories: ["sablon"],
    tags: ["Sablon Plastisol & Waterbased", "Baju Baru Polos"],
    desc: "Studio sablon anak muda dekat area kampus. Spesialis cetak line-art tajam & grafis Neo-Nusantara."
  },
  {
    id: "m3",
    name: "Rumah Perca & Wastra Karya",
    area: "Kec. Blimbing · 2,5 km",
    rating: "4.8",
    estimate: "4–5 Hari Kerja",
    categories: ["upcycle", "wastra"],
    tags: ["Spesialis Wastra", "Tenun & Batik Perca"],
    desc: "Berkolaborasi langsung dengan perajin batik lokal untuk menyediakan kain perca premium zero-waste."
  },
  {
    id: "m4",
    name: "Jahit & Sablon Komunitas Sukun",
    area: "Kec. Sukun · 3,1 km",
    rating: "4.8",
    estimate: "3–5 Hari Kerja",
    categories: ["upcycle", "sablon", "wastra"],
    tags: ["All-in-One Upcycle + Sablon", "Custom Baju Baru"],
    desc: "Melayani pengerjaan satu atap untuk modifikasi potongan, tempel perca, hingga sablon monokrom."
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
      `${savedDraft.itemName} · ${savedDraft.wastraLabel} · ${savedDraft.sablonLabel}`;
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
          Pesan ke Mitra Ini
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
      : "Rp77.000 (Estimasi Dasar)";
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
      mode: savedDraft ? savedDraft.mode : "upcycle",
      item: savedDraft ? savedDraft.itemName : "Custom Upcycle Langsung",
      details: savedDraft
        ? `${savedDraft.styleLabel} · ${savedDraft.wastraLabel} · ${savedDraft.sablonLabel}`
        : "Konsultasi langsung dengan mitra",
      total: savedDraft ? savedDraft.total : 77000,
      step: 0
    };

    orders.unshift(newOrder);
    localStorage.setItem("bajuku_orders", JSON.stringify(orders));
    localStorage.removeItem("bajuku_draft_order");
    window.location.href = "lacak.html";
  });

  renderMitra("all");
}

/* ---------- 4. LACAK & ECO-REWARD (lacak.html) ---------- */
const STEP_LABELS = [
  "1. Pesanan & Tech-Pack Diterima",
  "2. Potong Pola & Perca Wastra",
  "3. Proses Jahit / Sablon",
  "4. Quality Control & Siap Kirim"
];

function initLacakPage() {
  const container = document.getElementById("ordersContainer");
  let orders = JSON.parse(localStorage.getItem("bajuku_orders") || "[]");

  if (orders.length === 0) {
    orders = [
      {
        id: "BJK-2026",
        date: "Hari ini",
        customer: "Aulia (Contoh Demo)",
        delivery: "Kurir Lokal Malang (Pick-up & Antar)",
        mitra: "Atelier Jahit Bu Sari",
        area: "Kec. Klojen",
        mode: "upcycle",
        item: "Kemeja Denim Kebesaran",
        details: "Boxy Cropped Fit · Saku Perca Batik Malangan · Motif Teratai Line-Art",
        total: 121000,
        step: 1
      }
    ];
    localStorage.setItem("bajuku_orders", JSON.stringify(orders));
  }

  function updateEcoStats() {
    const upcycleCount = orders.filter((o) => o.mode === "upcycle").length;
    const totalPoints = 120 + orders.length * 60;
    const savedKg = (0.7 + upcycleCount * 0.7).toFixed(1);
    const savedWater = 1900 + upcycleCount * 1900;
    const pct = Math.min(100, Math.round((totalPoints / 300) * 100));

    document.getElementById("ecoPointsDisplay").textContent = `${totalPoints} Poin`;
    document.getElementById("ecoKgDisplay").textContent = `${savedKg} kg`;
    document.getElementById("ecoWaterDisplay").textContent = `${savedWater.toLocaleString("id-ID")} L`;
    document.getElementById("ecoProgressFill").style.width = `${pct}%`;

    const remaining = Math.max(0, 300 - totalPoints);
    document.getElementById("ecoRankDisplay").textContent =
      remaining === 0
        ? "Level: Duta Ngrumat · Voucher Diskon Rp20.000 sudah bisa diklaim!"
        : `Level: Penggerak Sirkular · Sisa ${remaining} poin menuju Voucher Diskon Rp20.000`;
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
            <span class="tag-navy">${o.mode === "upcycle" ? "Upcycle Baju Lama" : "Custom Baju Baru"}</span>
            <h3 class="mt-12">${o.item}</h3>
            <p class="mitra-meta">${o.details}</p>
            <p class="mitra-meta">Dirumat oleh: <strong>${o.mitra}</strong> (${o.area}) · ${o.delivery}</p>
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
          <small style="color: var(--muted);">Pemesan: ${o.customer}</small>
          <button type="button" class="btn btn-navy-outline btn-sm advance-step-btn" data-index="${idx}">
            ${o.step < 3 ? "Simulasikan Progres Berikutnya →" : "✓ Pesanan Selesai (Ulangi Simulasi)"}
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