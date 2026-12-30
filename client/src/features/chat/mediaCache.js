import { chatService } from '@/services/chatService';

// Attachments are private, so they are fetched with the session and shown
// from memory. Each is downloaded once per visit.
const urls = new Map(); // media id → object URL
const loading = new Map();

export const knownUrl = (id) => urls.get(id);

// The sender already has the file: no need to download it again.
export const rememberUrl = (id, url) => {
  if (id && url && !urls.has(id)) urls.set(id, url);
};

export const loadMedia = (id) => {
  if (urls.has(id)) return Promise.resolve(urls.get(id));
  if (!loading.has(id)) {
    loading.set(id, chatService.media(id)
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        urls.set(id, url);
        return url;
      })
      .finally(() => loading.delete(id)));
  }
  return loading.get(id);
};

export const downloadMedia = async (media) => {
  const url = await loadMedia(media.id);
  const link = document.createElement('a');
  link.href = url;
  link.download = media.name || 'download';
  document.body.append(link);
  link.click();
  link.remove();
};

// Signing out leaves nothing behind.
export const forgetMedia = () => {
  urls.forEach((url) => URL.revokeObjectURL(url));
  urls.clear();
};
