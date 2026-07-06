const DB_NAME = "oneredditaday";
const DB_VERSION = 1;
const STORE_NAME = "pageCache";

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function withStore(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);

        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);

        Promise.resolve(fn(store))
          .then(resolve)
          .catch(reject);
      })
  );
}

const OneRedditDB = {
  get(key) {
    return withStore("readonly", (store) =>
      new Promise((resolve, reject) => {
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      })
    );
  },

  set(entry) {
    return withStore("readwrite", (store) =>
      new Promise((resolve, reject) => {
        const request = store.put(entry);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      })
    );
  },

  clearExpired(today) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          const request = store.openCursor();

          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) {
              return;
            }
            if (cursor.value.date !== today) {
              cursor.delete();
            }
            cursor.continue();
          };

          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        })
    );
  },

  clearOldest(count = 5) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, "readwrite");
          const store = tx.objectStore(STORE_NAME);
          const all = store.getAll();

          all.onsuccess = () => {
            const entries = all.result || [];
            entries
              .sort((a, b) => a.date.localeCompare(b.date))
              .slice(0, count)
              .forEach((entry) => store.delete(entry.key));
          };

          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        })
    );
  },
};

if (typeof self !== "undefined" && self.OneRedditDB === undefined) {
  self.OneRedditDB = OneRedditDB;
}
