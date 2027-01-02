// What the search field looks through. It is the same field on every page;
// inside the Complaint Box it searches complaints.
export const searchScope = (pathname) => (pathname.startsWith('/complaints')
  ? { path: '/complaints', label: 'Search complaints', placeholder: 'Title, place or category', about: 'Search complaints by title, place or category' }
  : { path: '/explore', label: 'Search ForReal', placeholder: 'Debates, people, talks or #tags', about: 'Search debates, people and talks' });

// The address of the results. A filter that is already set on the complaints
// stays; an empty search shows everything again.
export const searchUrl = ({ pathname, search }, query) => {
  const { path } = searchScope(pathname);
  const params = new URLSearchParams(pathname === '/complaints' ? search : '');
  if (query) params.set('q', query);
  else params.delete('q');
  return `${path}${params.size ? `?${params}` : ''}`;
};
