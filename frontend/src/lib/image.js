/**
 * Kompresi foto di klien (target < 1 MB) sebelum dikirim ke server.
 * Server tetap memproses ulang (resize + hapus EXIF), ini hanya menghemat kuota.
 */

const MAX_DIMENSION = 1280;
const TARGET_BYTES = 900 * 1024;
const MIN_QUALITY = 0.45;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Foto tidak dapat dibaca. Coba ambil ulang.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Gagal memproses foto.'))),
      'image/jpeg',
      quality
    );
  });
}

/**
 * @param {Blob} source - hasil capture kamera / file gambar
 * @returns {Promise<File>} JPEG terkompresi
 */
export async function compressImage(source) {
  const img = await loadImage(source);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pemrosesan foto.');
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.85;
  let blob = await canvasToBlob(canvas, quality);
  while (blob.size > TARGET_BYTES && quality > MIN_QUALITY) {
    quality = Math.max(MIN_QUALITY, quality - 0.1);
    blob = await canvasToBlob(canvas, quality);
  }

  const name = `foto-absen-${Date.now()}.jpg`;
  return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
}

/** Ambil satu frame dari elemen <video> lalu kompres. */
export async function captureFrame(video) {
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) throw new Error('Kamera belum siap. Tunggu sebentar lalu coba lagi.');

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pemrosesan foto.');
  ctx.drawImage(video, 0, 0, width, height);

  const blob = await canvasToBlob(canvas, 0.9);
  return compressImage(blob);
}