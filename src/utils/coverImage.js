/**
 * Prépare une photo de couverture de challenge avant l'envoi :
 * recadrée au format 16:9, réduite à 1200 × 675 au plus, convertie en
 * WebP (JPEG si le navigateur ne sait pas faire de WebP), sous 1 Mo.
 * Rien ne quitte le téléphone avant cette étape.
 */
export const COVER_MAX_INPUT = 15 * 1024 * 1024; // 15 Mo : au-delà, photo refusée
const MAX_OUTPUT = 1024 * 1024;                   // limite du stockage : 1 Mo
const W = 1200;
const H = 675;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Cette image n'a pas pu être lue. Essaie une photo JPG ou PNG.")); };
    img.src = url;
  });
}

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

export async function prepareCover(file) {
  if (!file) throw new Error('Choisis une photo.');
  if (!/^image\//.test(file.type)) throw new Error('Choisis une image (JPG, PNG ou WebP).');
  if (file.size > COVER_MAX_INPUT) throw new Error('Photo trop lourde (15 Mo maximum).');
  const img = await loadImage(file);

  // Recadrage centré au format 16:9, sans agrandir une petite photo
  const ratio = W / H;
  let sw = img.naturalWidth;
  let sh = Math.round(sw / ratio);
  if (sh > img.naturalHeight) { sh = img.naturalHeight; sw = Math.round(sh * ratio); }
  const sx = Math.round((img.naturalWidth - sw) / 2);
  const sy = Math.round((img.naturalHeight - sh) / 2);
  const outW = Math.min(W, sw);
  const outH = Math.round(outW / ratio);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    let blob = await toBlob(canvas, 'image/webp', quality);
    let ext = 'webp';
    if (!blob || blob.type !== 'image/webp') { blob = await toBlob(canvas, 'image/jpeg', quality); ext = 'jpg'; }
    if (blob && blob.size <= MAX_OUTPUT) return { blob, ext, type: blob.type };
  }
  throw new Error("Cette photo reste trop lourde après réduction. Essaie une autre image.");
}
