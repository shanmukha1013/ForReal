import { dropCache, updateCache } from '@/lib/cache';

// A complaint is remembered in several lists and on its own page. A change
// made in one place is made in all of them.
export const patchList = (data, id, updates) => {
  if (!data?.complaints?.some((c) => c._id === id)) return data;
  return { ...data, complaints: data.complaints.map((c) => (c._id === id ? { ...c, ...updates } : c)) };
};

export const patchEverywhere = (id, updates) => {
  updateCache('complaints', (data) => patchList(data, id, updates));
  updateCache(`complaint:${id}`, (data) => (data?.complaint ? { ...data, complaint: { ...data.complaint, ...updates } } : data));
};

// After something was published, deleted or moved, lists and counts are
// asked for again.
export const forgetComplaints = (id) => {
  dropCache('complaints');
  dropCache('complaint-overview');
  if (id) dropCache(`complaint:${id}`);
};
