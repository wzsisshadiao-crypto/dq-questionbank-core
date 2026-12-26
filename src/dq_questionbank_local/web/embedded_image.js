"use strict";

// Display only embedded raster bytes. References never trigger file or network requests.
globalThis.dqEmbeddedImage = async function drawEmbeddedImage(asset, anchor, label, display) {
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(asset.uri);
  if (asset.kind !== "image" || !match || match[2].length > 1400000) return;
  try {
    const bytes = Uint8Array.from(atob(match[2]), character => character.charCodeAt(0));
    const blob = new Blob([bytes], { type: "image/" + match[1].toLowerCase() });
    const bitmap = await createImageBitmap(blob);
    try {
      if (!anchor.isConnected) return;
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 640 / bitmap.width, 480 / bitmap.height);
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.className = "embedded-question-image";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", label);
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      display(canvas);
    } finally {
      bitmap.close();
    }
  } catch {
    // Keep the accessible reference if a raster cannot be displayed.
  }
};
