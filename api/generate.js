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

    const instruction = imageBase64
      ? `You are a professional fashion redesign visualizer.
Edit and redesign the clothing item shown in the uploaded photo according to the user's request below.
Keep the base fabric feel recognizable as an upcycled version of the original garment, while clearly applying all requested redesign changes and add-ons.

USER REDESIGN REQUEST:
- Main instruction: ${prompt || "Redesign into a modern, stylish casual silhouette"}
- Preferred silhouette/style: ${style}
- Requested add-ons: ${addonsText}

OUTPUT REQUIREMENTS:
1. Generate ONE clean, photorealistic studio product photograph (front view, centered on a soft warm off-white studio background, crisp natural lighting, no watermarks, no messy text on the image) showing the finished redesigned garment.
2. Also write a brief response in natural Indonesian (2-3 short sentences only) summarizing the main tailoring steps for a local tailor to execute this design.`
      : `You are a professional fashion redesign visualizer.
Generate ONE clean, photorealistic studio product photograph of a redesigned clothing item based on the user's request below.

USER REDESIGN REQUEST:
- Main instruction: ${prompt || "Modern upcycled casual denim jacket"}
- Preferred silhouette/style: ${style}
- Requested add-ons: ${addonsText}

OUTPUT REQUIREMENTS:
1. Generate ONE photorealistic studio fashion product photo (front view, ghost mannequin or neat flat-lay on a soft warm off-white background, clean studio lighting, no text overlays, no watermarks).
2. Also write a brief response in natural Indonesian (2-3 short sentences only) summarizing how a local tailor can create this redesign.`;

    const parts = [{ text: instruction }];
    if (imageBase64 && imageMimeType) {
      parts.push({
        inlineData: {
          mimeType: imageMimeType,
          data: imageBase64
        }
      });
    }

    // Daftar model generasi gambar Gemini aktif (otomatis fallback jika salah satu limit/tidak tersedia)
    const imageModels = [
      "gemini-3.1-flash-image",
      "gemini-2.5-flash-image",
      "gemini-3.1-flash-lite-image"
    ];

    let lastError = "Gagal menghasilkan gambar dari Gemini API.";

    for (const model of imageModels) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ["TEXT", "IMAGE"]
          }
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        lastError = `[${model}] ${errText}`;
        continue;
      }

      const data = await response.json();
      const candidateParts = data?.candidates?.[0]?.content?.parts || [];

      let generatedImage = null;
      let generatedMime = "image/png";
      let tailorNote = "";

      for (const p of candidateParts) {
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
          modelUsed: model,
          imageDataUrl: `data:${generatedMime};base64,${generatedImage}`,
          tailorNote:
            tailorNote ||
            "Desain berhasil dibuat. Panduan visual ini siap dikirim ke penjahit lokal pilihanmu."
        });
      }

      lastError = `[${model}] Model merespons tanpa gambar.`;
    }

    return res.status(502).json({
      error: "AI belum berhasil menghasilkan gambar. Pastikan API Key aktif dan memiliki kuota generasi gambar.",
      detail: lastError
    });
  } catch (err) {
    return res.status(500).json({
      error: "Terjadi kesalahan pada server AI.",
      detail: err.message
    });
  }
};