/*
 * Draws a photo again at a sensible size. Phone photos are several megabytes;
 * a screen needs a fraction of that. What comes out is only the picture: the
 * place, time and device a camera writes into the file are gone, and a photo
 * taken sideways is upright.
 */
export const redrawPhoto = async (file, { maxEdge = 1600, quality = 0.82 } = {}) => {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#FFFFFF'; // transparent areas turn white, not black
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  return { blob, width: canvas.width, height: canvas.height, scale };
};
