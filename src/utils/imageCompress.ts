const ALLOWED_INPUT_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Selected file is not a valid image.'));
    img.src = dataUrl;
  });
}

export async function prepareImageForUpload(
  file: File,
  options: { maxDimension?: number; targetMaxBytes?: number; quality?: number } = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 1600;
  const targetMaxBytes = options.targetMaxBytes ?? 1_500_000;
  const quality = options.quality ?? 0.84;

  if (!ALLOWED_INPUT_TYPES.has(file.type.toLowerCase())) {
    throw new Error('Please choose a JPG, PNG, WebP, or GIF image (SVG is not allowed).');
  }

  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image is too large (max 12 MB before compression).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Preserve animated GIFs as-is if within size budget
  if (file.type.toLowerCase() === 'image/gif') {
    if (file.size > targetMaxBytes) {
      throw new Error('GIF image is too large. Please use a smaller GIF or JPG/WebP.');
    }
    return rawDataUrl;
  }

  // Keep already-small images untouched if no resize is needed
  const img = await loadImageElement(rawDataUrl);
  const longest = Math.max(img.naturalWidth, img.naturalHeight);
  if (file.size <= targetMaxBytes && longest <= maxDimension) {
    return rawDataUrl;
  }

  const scale = longest > maxDimension ? maxDimension / longest : 1;
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;

  ctx.drawImage(img, 0, 0, width, height);

  // Prefer WebP when supported for compact storage; keep PNG for transparent logos/graphics when small
  const preferPng = file.type.toLowerCase() === 'image/png' && maxDimension <= 800;
  const outputMime = preferPng ? 'image/png' : 'image/webp';
  let result = canvas.toDataURL(outputMime, quality);

  // Fallback to JPEG if browser didn't encode WebP
  if (!result.startsWith('data:image/webp') && outputMime === 'image/webp') {
    result = canvas.toDataURL('image/jpeg', quality);
  }

  // If still slightly too large, step down quality once
  if (result.length * 0.75 > targetMaxBytes) {
    result = canvas.toDataURL('image/jpeg', 0.72);
  }

  return result;
}
