module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const hfToken = (process.env.HF_TOKEN || "").trim();

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const {
      prompt = "",
      style = "Bebas sesuai perintah",
      addons = [],
      imageBase64 = null,
      imageMimeType = "image/jpeg"
    } = body;

    const addonsText = addons.length > 0 ? addons.join(", ") : "Tidak ada";
    const userPrompt = prompt.trim() || "Ubah desain pakaian sesuai gaya pilihan";

    // =========================================================================
    // TAHAP 1: Susun Instruksi Edit Ketat (Mengunci Foto Asli) + Catatan Penjahit
    // =========================================================================
    let editInstruction = `Keep the exact same clothing item, fabric color, folds, sleeves, hanger/mannequin, and plain background from the original image completely unchanged. ONLY apply this specific modification: ${userPrompt}${
      style !== "Bebas sesuai perintah" ? `, adjusted to ${style}` : ""
    }${addons.length > 0 ? `, adding ${addonsText}` : ""}. Photorealistic product photo, seamless stitching.`;

    let tailorNote =
      "Pertahankan struktur utama pakaian asli dan terapkan perubahan hanya pada bagian yang diminta dengan jahitan rapi.";

    if (geminiKey) {
      const plannerPrompt = `Kamu adalah asisten teknis fashion redesign untuk platform bajuku.co.
Pengguna ${imageBase64 ? "MENGUNGGAH FOTO BAJU ASLI dan ingin mengedit HANYA bagian tertentu dari foto tersebut tanpa mengubah keseluruhan baju" : "ingin membuat visual desain baju dari deskripsi teks"}.

Perintah pengguna: "${userPrompt}"
Arah potongan: "${style}"
Add-on tambahan: "${addonsText}"

Tugasmu:
1. Buat "editInstruction" dalam Bahasa Inggris yang sangat presisi untuk model Image-to-Image Editor. Jika ada foto asli, WAJIB mulai dengan kalimat yang mengunci seluruh bagian foto asli (warna kain dasar, bentuk kerah/lengan/badan, gantungan/latar belakang) agar TIDAK berubah, lalu jelaskan secara spesifik bagian mana saja yang diubah sesuai perintah pengguna.
2. Buat "tailorNote" (2-3 kalimat ringkas dalam Bahasa Indonesia) untuk panduan penjahit lokal.

Balas HANYA dalam JSON valid:
{
  "editInstruction": "...",
  "tailorNote": "..."
}`;

      const plannerParts = [{ text: plannerPrompt }];
      if (imageBase64) {
        plannerParts.push({
          inlineData: { mimeType: imageMimeType, data: imageBase64 }
        });
      }

      const plannerUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${geminiKey}`;
      const plannerResp = await fetch(plannerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: plannerParts }],
          generationConfig: {
            temperature: 0.3,
            responseMimeType: "application/json"
          }
        })
      });

      if (plannerResp.ok) {
        const plannerData = await plannerResp.json();
        const rawText = plannerData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        try {
          const parsed = JSON.parse(rawText);
          if (parsed.editInstruction) editInstruction = parsed.editInstruction;
          if (parsed.tailorNote) tailorNote = parsed.tailorNote;
        } catch (_) {}
      }
    }

    // =========================================================================
    // TAHAP 2A: Coba Gemini Native Image Editing (Jika Akun Punya Saldo/Trial)
    // =========================================================================
    if (geminiKey) {
      const geminiImageModels = [
        "gemini-2.5-flash-image",
        "gemini-3.1-flash-image-preview"
      ];

      const geminiParts = [{ text: editInstruction }];
      if (imageBase64) {
        geminiParts.push({
          inlineData: { mimeType: imageMimeType, data: imageBase64 }
        });
      }

      for (const model of geminiImageModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: geminiParts }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
          })
        });

        if (!response.ok) continue;

        const data = await response.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        for (const p of parts) {
          const imgData = p.inlineData || p.inline_data;
          if (imgData && imgData.data) {
            const mime = imgData.mimeType || imgData.mime_type || "image/png";
            return res.status(200).json({
              success: true,
              imageDataUrl: `data:${mime};base64,${imgData.data}`,
              tailorNote
            });
          }
        }
      }
    }

    // =========================================================================
    // TAHAP 2B: Image-to-Image Editing Gratis via Hugging Face Inference Providers
    // =========================================================================
    if (hfToken && imageBase64) {
      const dataUri = `data:${imageMimeType};base64,${imageBase64}`;
      const editTargets = [
        {
          url: "https://router.huggingface.co/fal-ai/fal-ai/qwen-image-edit",
          payload: { prompt: editInstruction, image_urls: [dataUri] }
        },
        {
          url: "https://router.huggingface.co/fal-ai/fal-ai/flux-2/klein/9b/edit",
          payload: { prompt: editInstruction, image_urls: [dataUri] }
        },
        {
          url: "https://router.huggingface.co/fal-ai/fal-ai/flux-pro/kontext",
          payload: { prompt: editInstruction, image_url: dataUri }
        }
      ];

      let lastHfError = "";

      for (const target of editTargets) {
        const hfResp = await fetch(target.url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${hfToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(target.payload),
          signal: AbortSignal.timeout(28000)
        });

        if (!hfResp.ok) {
          lastHfError = await hfResp.text();
          continue;
        }

        const contentType = hfResp.headers.get("content-type") || "";
        if (contentType.startsWith("image/")) {
          const buf = Buffer.from(await hfResp.arrayBuffer());
          return res.status(200).json({
            success: true,
            imageDataUrl: `data:${contentType};base64,${buf.toString("base64")}`,
            tailorNote
          });
        }

        const jsonOut = await hfResp.json().catch(() => null);
        const outputUrl = jsonOut?.images?.[0]?.url || jsonOut?.image?.url || jsonOut?.url;
        if (outputUrl) {
          if (outputUrl.startsWith("data:image/")) {
            return res.status(200).json({
              success: true,
              imageDataUrl: outputUrl,
              tailorNote
            });
          }
          const fetchedImg = await fetch(outputUrl);
          if (fetchedImg.ok) {
            const imgType = fetchedImg.headers.get("content-type") || "image/png";
            const imgBuf = Buffer.from(await fetchedImg.arrayBuffer());
            return res.status(200).json({
              success: true,
              imageDataUrl: `data:${imgType};base64,${imgBuf.toString("base64")}`,
              tailorNote
            });
          }
        }
      }

      return res.status(502).json({
        error: `Gagal memproses gambar di Hugging Face: ${lastHfError.slice(0, 220)}`
      });
    }

    if (imageBase64 && !hfToken) {
      return res.status(400).json({
        error:
          "HF_TOKEN belum terbaca di Production. Pastikan kotak Production tercentang di Vercel Environment Variables lalu lakukan Redeploy."
      });
    }

    // =========================================================================
    // TAHAP 2C: Text-to-Image (HANYA jika pengguna TIDAK mengunggah foto)
    // =========================================================================
    const seed = Math.floor(Math.random() * 1000000);
    const t2iPrompt = `${editInstruction}, studio product photography on soft warm off-white background, ghost mannequin, front view, photorealistic, high detail, no text`;
    const t2iUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      t2iPrompt
    )}?width=768&height=768&model=flux&nologo=true&seed=${seed}`;

    const t2iResp = await fetch(t2iUrl, { signal: AbortSignal.timeout(25000) });
    if (!t2iResp.ok) {
      return res.status(502).json({
        error: "Server generator desain sedang sibuk. Silakan coba klik Generate sekali lagi."
      });
    }

    const t2iType = t2iResp.headers.get("content-type") || "image/jpeg";
    const t2iBuf = Buffer.from(await t2iResp.arrayBuffer());

    return res.status(200).json({
      success: true,
      imageDataUrl: `data:${t2iType};base64,${t2iBuf.toString("base64")}`,
      tailorNote
    });
  } catch (err) {
    return res.status(500).json({
      error: `Terjadi kendala pada server AI: ${err.message}`
    });
  }
};
