module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const cfAccountId = (process.env.CF_ACCOUNT_ID || "").trim();
  const cfApiToken = (process.env.CF_API_TOKEN || "").trim();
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
    let editInstruction = `Keep the exact same clothing item, base fabric color, folds, sleeves, hanger, and plain background from the reference image unchanged. ONLY apply this specific change: ${userPrompt}${
      style !== "Bebas sesuai perintah" ? `, adjusted to ${style}` : ""
    }${addons.length > 0 ? `, adding ${addonsText}` : ""}. Photorealistic studio product photo.`;

    let tailorNote =
      "Pertahankan struktur utama pakaian asli dan terapkan perubahan hanya pada bagian yang diminta dengan jahitan rapi.";

    if (geminiKey) {
      const plannerPrompt = `Kamu adalah asisten teknis fashion redesign untuk platform bajuku.co.
Pengguna ${
        imageBase64
          ? "MENGUNGGAH FOTO BAJU ASLI dan ingin mengedit HANYA bagian tertentu dari foto tersebut tanpa mengubah keseluruhan baju"
          : "ingin membuat visual desain baju dari deskripsi teks"
      }.

Perintah pengguna: "${userPrompt}"
Arah potongan: "${style}"
Add-on tambahan: "${addonsText}"

Tugasmu:
1. Buat "editInstruction" dalam Bahasa Inggris yang sangat presisi untuk model Image Editing (FLUX.2 / Gemini). Jika ada foto asli, WAJIB mulai dengan kalimat yang mengunci seluruh bagian foto asli (warna kain dasar, bentuk kerah/lengan/badan, gantungan/latar belakang) agar TIDAK berubah, lalu jelaskan secara spesifik bagian mana saja yang diubah sesuai perintah pengguna.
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
            temperature: 0.25,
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
    // TAHAP 2A: Cloudflare Workers AI — FLUX.2 [klein] 9B (Gratis 10.000 Neurons/Hari)
    // =========================================================================
    if (cfAccountId && cfApiToken) {
      const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/ai/run/@cf/black-forest-labs/flux-2-klein-9b`;
      const form = new FormData();
      form.append("prompt", editInstruction);
      form.append("width", "768");
      form.append("height", "768");
      form.append("guidance", "4.0");

      if (imageBase64) {
        const imgBuffer = Buffer.from(imageBase64, "base64");
        const imgBlob = new Blob([imgBuffer], { type: imageMimeType || "image/jpeg" });
        form.append("input_image_0", imgBlob, "garment.jpg");
      }

      const cfResp = await fetch(cfUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfApiToken}`
        },
        body: form,
        signal: AbortSignal.timeout(28000)
      });

      if (!cfResp.ok) {
        const errText = await cfResp.text();
        return res.status(502).json({
          error: `Cloudflare Workers AI gagal (${cfResp.status}): ${errText.slice(0, 220)}`
        });
      }

      const contentType = cfResp.headers.get("content-type") || "";
      if (contentType.startsWith("image/")) {
        const buf = Buffer.from(await cfResp.arrayBuffer());
        return res.status(200).json({
          success: true,
          imageDataUrl: `data:${contentType};base64,${buf.toString("base64")}`,
          tailorNote
        });
      }

      const cfJson = await cfResp.json();
      const b64Image = cfJson?.result?.image || cfJson?.image;
      if (b64Image) {
        return res.status(200).json({
          success: true,
          imageDataUrl: b64Image.startsWith("data:")
            ? b64Image
            : `data:image/png;base64,${b64Image}`,
          tailorNote
        });
      }
    }

    // =========================================================================
    // TAHAP 2B: Gemini Native Image Editing (Jika Akun Punya Saldo/Trial)
    // =========================================================================
    if (geminiKey) {
      const geminiImageModels = ["gemini-2.5-flash-image", "gemini-3.1-flash-image-preview"];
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
    // TAHAP 2C: Hugging Face fal-ai/flux/dev/image-to-image (Jika Punya Kredit HF)
    // =========================================================================
    if (hfToken && imageBase64) {
      const dataUri = `data:${imageMimeType};base64,${imageBase64}`;
      const hfResp = await fetch(
        "https://router.huggingface.co/fal-ai/fal-ai/flux/dev/image-to-image",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${hfToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            prompt: editInstruction,
            image_url: dataUri,
            strength: 0.62,
            num_inference_steps: 28,
            guidance_scale: 3.5
          }),
          signal: AbortSignal.timeout(28000)
        }
      );

      if (hfResp.ok) {
        const jsonOut = await hfResp.json().catch(() => null);
        const outputUrl = jsonOut?.images?.[0]?.url || jsonOut?.image?.url;
        if (outputUrl) {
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
    }

    if (imageBase64) {
      return res.status(400).json({
        error:
          "Tambahkan CF_ACCOUNT_ID dan CF_API_TOKEN gratis dari Cloudflare Workers AI di Environment Variables Vercel agar AI dapat mengedit foto bajumu tanpa mengubah bentuk aslinya."
      });
    }

    // =========================================================================
    // TAHAP 2D: Text-to-Image (HANYA jika pengguna tidak mengunggah foto)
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
