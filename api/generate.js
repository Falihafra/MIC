module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "GEMINI_API_KEY belum dipasang di Environment Variables Vercel."
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const {
      prompt = "",
      style = "Bebas sesuai perintah",
      addons = [],
      imageBase64 = null,
      imageMimeType = null
    } = body;

    const addonsText = addons.length > 0 ? addons.join(", ") : "Tidak ada tambahan khusus";
    const userPrompt = prompt.trim() || "Ubah menjadi pakaian kasual modern yang rapi dan stylish";

    // =========================================================================
    // JALUR 1: Coba Gemini Native Image Generation (jika akun punya billing)
    // =========================================================================
    const directInstruction = `You are a professional fashion redesign visualizer.
${imageBase64 ? "Redesign the clothing shown in the uploaded photo while keeping its base fabric recognizable." : "Create a redesigned clothing product photo based on the request."}
Request: ${userPrompt}
Style: ${style}
Add-ons: ${addonsText}
Generate ONE clean photorealistic studio product photo on a soft warm off-white background (no watermarks, no text overlays), and write 2-3 short sentences in Indonesian explaining the tailoring steps.`;

    const directParts = [{ text: directInstruction }];
    if (imageBase64 && imageMimeType) {
      directParts.push({
        inlineData: { mimeType: imageMimeType, data: imageBase64 }
      });
    }

    const paidImageModels = [
      "gemini-3.1-flash-lite-image",
      "gemini-3.1-flash-image",
      "gemini-2.5-flash-image"
    ];

    let geminiErrorMsg = "";

    for (const model of paidImageModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: directParts }],
          generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        geminiErrorMsg = errJson?.error?.message || `HTTP ${response.status}`;
        // Jika API key tidak valid, langsung hentikan dan beri tahu user
        if (geminiErrorMsg.toLowerCase().includes("api key not valid")) {
          return res.status(401).json({
            error: "GEMINI_API_KEY tidak valid. Periksa kembali salinan kunci dari Google AI Studio."
          });
        }
        continue;
      }

      const data = await response.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      let generatedImage = null;
      let generatedMime = "image/png";
      let tailorNote = "";

      for (const p of parts) {
        const imgData = p.inlineData || p.inline_data;
        if (imgData && imgData.data) {
          generatedImage = imgData.data;
          generatedMime = imgData.mimeType || imgData.mime_type || "image/png";
        }
        if (p.text) {
          tailorNote += (tailorNote ? " " : "") + p.text.trim();
        }
      }

      if (generatedImage) {
        return res.status(200).json({
          success: true,
          imageDataUrl: `data:${generatedMime};base64,${generatedImage}`,
          tailorNote:
            tailorNote ||
            "Desain berhasil dibuat. Panduan visual ini siap dikirim ke penjahit lokal pilihanmu."
        });
      }
    }

    // =========================================================================
    // JALUR 2 (OTOMATIS GRATIS): Gemini Vision/Text + Free Flux Image Generator
    // =========================================================================
    const plannerPrompt = `Kamu adalah desainer fashion redesign untuk platform bajuku.co.
Analisis permintaan pengguna berikut${imageBase64 ? " beserta foto pakaian lama yang diunggah (perhatikan jenis kain, warna utama, dan motif aslinya)" : ""}:
- Perintah desain: "${userPrompt}"
- Arah potongan: "${style}"
- Add-on tambahan: "${addonsText}"

Balas HANYA dalam JSON valid dengan 2 field berikut:
{
  "tailorNote": "2-3 kalimat ringkas dalam Bahasa Indonesia yang menjelaskan langkah penjahitan untuk mengubah pakaian tersebut sesuai permintaan.",
  "visualPrompt": "Deskripsi foto produk fashion dalam Bahasa Inggris yang sangat spesifik untuk generator gambar AI. Sebutkan warna dan tekstur kain dari foto asli (jika ada), bentuk potongan baru, serta seluruh add-on yang diminta. Akhiri dengan: studio product photography on soft warm off-white background, ghost mannequin, front view, crisp natural lighting, photorealistic, high detail, no text, no watermark."
}`;

    const plannerParts = [{ text: plannerPrompt }];
    if (imageBase64 && imageMimeType) {
      plannerParts.push({
        inlineData: { mimeType: imageMimeType, data: imageBase64 }
      });
    }

    let tailorNote =
      "Potong dan sesuaikan pola pakaian sesuai siluet yang dipilih, lalu pasang detail tambahan dengan jahitan tindas yang rapi.";
    let visualPrompt = `Redesigned ${userPrompt}, ${style}, featuring ${addonsText}, studio product photography on soft warm off-white background, ghost mannequin, front view, photorealistic, high detail, no text`;

    const freeTextModels = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
    for (const textModel of freeTextModels) {
      const textUrl = `https://generativelanguage.googleapis.com/v1beta/models/${textModel}:generateContent?key=${apiKey}`;
      const textResp = await fetch(textUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: plannerParts }],
          generationConfig: {
            temperature: 0.6,
            responseMimeType: "application/json"
          }
        })
      });

      if (textResp.ok) {
        const textData = await textResp.json();
        const rawJson = textData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        try {
          const parsed = JSON.parse(rawJson);
          if (parsed.tailorNote) tailorNote = parsed.tailorNote;
          if (parsed.visualPrompt) visualPrompt = parsed.visualPrompt;
        } catch (_) {
          // Gunakan default visualPrompt jika parsing JSON meleset
        }
        break;
      }
    }

    // Generate gambar nyata menggunakan Flux (gratis, tanpa perlu billing)
    const seed = Math.floor(Math.random() * 1000000);
    const imageGenUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      visualPrompt
    )}?width=768&height=768&model=flux&nologo=true&seed=${seed}`;

    const imgResponse = await fetch(imageGenUrl, {
      signal: AbortSignal.timeout(25000)
    });

    if (!imgResponse.ok) {
      return res.status(502).json({
        error: `Server generator gambar sedang sibuk (HTTP ${imgResponse.status}). Coba klik Generate sekali lagi.`
      });
    }

    const contentType = imgResponse.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return res.status(502).json({
        error: "Respons generator gambar belum valid. Silakan coba klik Generate sekali lagi."
      });
    }

    const arrayBuffer = await imgResponse.arrayBuffer();
    const base64Img = Buffer.from(arrayBuffer).toString("base64");

    return res.status(200).json({
      success: true,
      imageDataUrl: `data:${contentType};base64,${base64Img}`,
      tailorNote
    });
  } catch (err) {
    return res.status(500).json({
      error: `Terjadi kendala saat memproses gambar: ${err.message}`
    });
  }
};
