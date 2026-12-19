/* TATA & SYN – trwały zapis danych (IndexedDB z awaryjnym localStorage) */
(function (root) {
  'use strict';
  var DB_NAME = 'tatasyn';
  var DB_VERSION = 1;
  var SCHEMA = 1;
  var db = null;
  var mode = 'none'; // 'idb' | 'local' | 'memory'
  var mem = { kv: {}, memories: {}, photos: {}, custom: {} };
  var lastError = null;

  function openIDB() {
    return new Promise(function (resolve, reject) {
      if (!root.indexedDB) return reject(new Error('Brak IndexedDB'));
      var req;
      try { req = root.indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { return reject(e); }
      req.onupgradeneeded = function (ev) {
        var d = req.result;
        // Migracje: tylko dodajemy magazyny, nigdy nie usuwamy danych użytkownika.
        if (ev.oldVersion < 1) {
          d.createObjectStore('kv', { keyPath: 'k' });
          var m = d.createObjectStore('memories', { keyPath: 'id' });
          m.createIndex('date', 'date');
          d.createObjectStore('photos', { keyPath: 'id' });
          d.createObjectStore('custom', { keyPath: 'id' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Błąd otwarcia bazy')); };
      req.onblocked = function () { reject(new Error('Baza zablokowana przez inną kartę')); };
      setTimeout(function () { reject(new Error('Przekroczono czas otwierania bazy')); }, 6000);
    });
  }

  function tx(store, rw, fn) {
    return new Promise(function (resolve, reject) {
      var t;
      try { t = db.transaction(store, rw ? 'readwrite' : 'readonly'); } catch (e) { return reject(e); }
      var os = t.objectStore(store);
      var out;
      try { out = fn(os); } catch (e) { return reject(e); }
      t.oncomplete = function () { resolve(out && out.result !== undefined ? out.result : out); };
      t.onerror = function () { lastError = t.error; reject(t.error); };
      t.onabort = function () { lastError = t.error; reject(t.error || new Error('Transakcja przerwana')); };
    });
  }

  function lsGet(k) { try { var v = root.localStorage.getItem('tatasyn:' + k); return v ? JSON.parse(v) : undefined; } catch (e) { return undefined; } }
  function lsSet(k, v) { root.localStorage.setItem('tatasyn:' + k, JSON.stringify(v)); }

  var Store = {
    init: function () {
      return openIDB().then(function (d) {
        db = d; mode = 'idb';
        db.onversionchange = function () { db.close(); };
        return Store.get('schema').then(function (s) {
          if (!s) return Store.set('schema', SCHEMA);
          // przyszłe migracje: if (s < 2) {...}
        });
      }).catch(function (e) {
        lastError = e;
        try { root.localStorage.setItem('tatasyn:test', '1'); root.localStorage.removeItem('tatasyn:test'); mode = 'local'; }
        catch (e2) { mode = 'memory'; }
        if (mode === 'local') {
          mem.kv = lsGet('kv') || {}; mem.memories = lsGet('memories') || {}; mem.photos = lsGet('photos') || {}; mem.custom = lsGet('custom') || {};
        }
      }).then(function () { return mode; });
    },
    mode: function () { return mode; },
    lastError: function () { return lastError; },

    get: function (k) {
      if (mode === 'idb') return tx('kv', false, function (os) { return os.get(k); }).then(function (r) { return r ? r.v : undefined; });
      return Promise.resolve(mem.kv[k]);
    },
    set: function (k, v) {
      if (mode === 'idb') return tx('kv', true, function (os) { return os.put({ k: k, v: v }); });
      mem.kv[k] = v; return persistLocal('kv');
    },
    all: function (store) {
      if (mode === 'idb') return tx(store, false, function (os) { return os.getAll(); });
      return Promise.resolve(Object.keys(mem[store]).map(function (id) { return mem[store][id]; }));
    },
    getItem: function (store, id) {
      if (mode === 'idb') return tx(store, false, function (os) { return os.get(id); });
      return Promise.resolve(mem[store][id]);
    },
    put: function (store, obj) {
      if (mode === 'idb') return tx(store, true, function (os) { return os.put(obj); });
      mem[store][obj.id] = obj; return persistLocal(store);
    },
    del: function (store, id) {
      if (mode === 'idb') return tx(store, true, function (os) { return os.delete(id); });
      delete mem[store][id]; return persistLocal(store);
    },
    estimate: function () {
      if (root.navigator && navigator.storage && navigator.storage.estimate) return navigator.storage.estimate().catch(function () { return null; });
      return Promise.resolve(null);
    },
    persist: function () {
      if (root.navigator && navigator.storage && navigator.storage.persist) {
        return navigator.storage.persisted().then(function (p) { return p || navigator.storage.persist(); }).catch(function () { return false; });
      }
      return Promise.resolve(false);
    }
  };

  function persistLocal(store) {
    if (mode !== 'local') return Promise.resolve();
    try { lsSet(store, mem[store]); return Promise.resolve(); }
    catch (e) { lastError = e; return Promise.reject(e); }
  }

  root.TS_STORE = Store;
})(this);
