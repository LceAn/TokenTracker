// Turning a picture the reader picked into something we can keep in the
// profile: a square, small enough to live in a JSON column, and a format every
// engine here can draw (WebP; JPEG where the browser cannot encode WebP).

export const AVATAR_MAX_FILE_BYTES = 8 * 1024 * 1024;
export const AVATAR_EDGE = 256;

const ACCEPTED = /^image\/(png|jpe?g|webp|gif|avif|bmp)$/i;

/** Why a file was refused, as a copy key suffix: "type" or "size". */
export function avatarFileProblem(file) {
  if (!file || !ACCEPTED.test(file.type || "")) return "type";
  if (file.size > AVATAR_MAX_FILE_BYTES) return "size";
  return null;
}

function loadImage(file) {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    image.src = url;
  });
}

/** The square in the middle, scaled to `edge` — what an avatar shows. */
function squareSource(image, edge) {
  const side = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height);
  const sx = ((image.naturalWidth || image.width) - side) / 2;
  const sy = ((image.naturalHeight || image.height) - side) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = edge;
  canvas.height = edge;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, sx, sy, side, side, 0, 0, edge, edge);
  return canvas;
}

/**
 * A data URL for the picked image, square and small. Rejects with an Error
 * whose `code` is "type", "size", "decode" or "canvas".
 */
export async function fileToAvatarDataUrl(file, { edge = AVATAR_EDGE, quality = 0.86 } = {}) {
  const problem = avatarFileProblem(file);
  if (problem) {
    const error = new Error(problem);
    error.code = problem;
    throw error;
  }
  const image = await loadImage(file);
  const canvas = squareSource(image, edge);
  const webp = canvas.toDataURL("image/webp", quality);
  // Safari before 14 and a few embedded webviews answer with PNG when asked for
  // WebP; PNG at this size is still small, and a real data URL either way.
  return webp.startsWith("data:image/") ? webp : canvas.toDataURL("image/png");
}
