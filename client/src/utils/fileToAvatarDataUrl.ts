// Center-crops an image file to a square and returns a small JPEG data URL
export async function fileToAvatarDataUrl(file: File, size = 128): Promise<string> {
    const bitmap = await createImageBitmap(file);

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;

    // JPEG has no transparency, so paint a background first
    ctx.fillStyle = "#333";
    ctx.fillRect(0, 0, size, size);

    // "Cover" fit: scale so the shorter side fills the square, crop the rest
    const scale = Math.max(size / bitmap.width, size / bitmap.height);
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;
    ctx.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
    bitmap.close();

    return canvas.toDataURL("image/jpeg", 0.85);
}