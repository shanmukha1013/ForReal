/*
 * What was on screen last time, so a page can be drawn before the server has
 * answered. Everything is scoped to one account and wiped on sign-out.
 */
const PREFIX = 'forreal:cache:1:';
const MAX_ENTRIES = 40;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const memory = new Map(); // key → { at, data }
let scope = 'guest';

const storageKey = (key) => `${PREFIX}${scope}:${key}`;

const ownKeys = (storage) => Object.keys(storage).filter((k) => k.startsWith(PREFIX));

const wipeStorage = () => {
  try {
    ownKeys(window.localStorage).forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Storage is blocked: there was nothing to wipe.
  }
};

const persist = (key, entry) => {
  try {
    const storage = window.localStorage;
    storage.setItem(storageKey(key), JSON.stringify(entry));
    const keys = ownKeys(storage);
    if (keys.length > MAX_ENTRIES) {
      const age = (k) => Number(storage.getItem(k)?.match(/^\{"at":(\d+)/)?.[1] || 0);
      keys.map((k) => [k, age(k)]).sort((a, b) => a[1] - b[1]).slice(0, keys.length - MAX_ENTRIES)
        .forEach(([k]) => storage.removeItem(k));
    }
  } catch {
    // Full or blocked. The copy in memory still works for this visit.
    wipeStorage();
  }
};

export const readEntry = (key) => {
  if (memory.has(key)) return memory.get(key);
  try {
    const entry = JSON.parse(window.localStorage.getItem(storageKey(key)));
    if (entry && Date.now() - entry.at < MAX_AGE_MS) {
      memory.set(key, entry);
      return entry;
    }
  } catch {
    // Unreadable entries are simply not there.
  }
  return null;
};

export const readCache = (key) => readEntry(key)?.data;

export const writeCache = (key, data) => {
  const entry = { at: Date.now(), data };
  memory.set(key, entry);
  persist(key, entry);
};

const isFor = (key, name) => key === name || key.startsWith(`${name}:`);

// Applies one change to every remembered answer below `name`, so that a page
// opened next shows it too. `update` returns what it got if nothing changes.
export const updateCache = (name, update) => {
  [...memory.keys()].filter((key) => isFor(key, name)).forEach((key) => {
    const entry = memory.get(key);
    const data = update(entry.data);
    if (data === entry.data) return;
    memory.set(key, { ...entry, data });
    persist(key, { ...entry, data });
  });
};

// Forgets a key and everything below it: 'debates' covers every debate list.
export const dropCache = (name) => {
  [...memory.keys()].filter((key) => isFor(key, name)).forEach((key) => memory.delete(key));
  try {
    const start = storageKey('');
    ownKeys(window.localStorage)
      .filter((k) => k.startsWith(start) && isFor(k.slice(start.length), name))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Nothing stored.
  }
};

// Called with the account id on sign-in, and with null on sign-out.
export const scopeCache = (userId) => {
  const next = userId || 'guest';
  if (next === scope) return;
  memory.clear();
  if (!userId) wipeStorage();
  scope = next;
};

const inFlight = new Map();

/*
 * Runs `fetcher` and remembers the result under `key`. The same request asked
 * for twice (a link being pressed, then its page opening) is sent once, and a
 * result younger than `freshFor` milliseconds is returned as it is.
 */
export const fetchCached = (key, fetcher, { freshFor = 0 } = {}) => {
  const entry = readEntry(key);
  if (entry && Date.now() - entry.at < freshFor) return Promise.resolve(entry.data);
  if (inFlight.has(key)) return inFlight.get(key);

  const startedIn = scope;
  const request = fetcher()
    .then((data) => {
      if (scope === startedIn) writeCache(key, data);
      return data;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
};
