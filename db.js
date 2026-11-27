/* خدمة ابتدائي ب — طبقة IndexedDB منخفضة المستوى (db.js)
 *
 * المسؤوليات: فتح القاعدة، إنشاء/ترقية المخازن بإصدارات، إدارة الاتصال، وعمليات
 * القراءة/الكتابة داخل معاملات (transactions). لا تحتوي أي منطق خاص بالتطبيق.
 * بقية التطبيق لا يستخدم IndexedDB مباشرة؛ بل يمر عبر data-service.js.
 */
(function (root) {
  'use strict';

  const DB_NAME = 'khedmet-ebtedaay-b-db';
  const DB_VERSION = 3;   // 2 = إضافة مخزن auditLog (سجل التدقيق الدائم)؛ 3 = إضافة مخزن outreach (سجل التواصل والافتقاد) — الترقية لا تمس أي بيانات موجودة

  /* تعريف المخازن. لكل مخزن: keyPath وفهارس. أي تغيير مستقبلي = رقم إصدار جديد + فرع في upgrade() */
  const STORES = {
    servants:   { keyPath: 'id',  indexes: [{ name: 'name', keyPath: 'name' }, { name: 'active', keyPath: 'active' }] },
    students:   { keyPath: 'id',  indexes: [{ name: 'name', keyPath: 'name' }, { name: 'grade', keyPath: 'grade' }, { name: 'active', keyPath: 'active' }] },
    meetings:   { keyPath: 'id',  indexes: [{ name: 'date', keyPath: 'date' }, { name: 'type', keyPath: 'type' }, { name: 'status', keyPath: 'status' }] },
    attendance: { keyPath: 'id',  indexes: [
      { name: 'meetingId', keyPath: 'meetingId' },
      { name: 'studentId', keyPath: 'studentId' },
      /* هوية السجل: اجتماع + مخدوم. الفهرس الفريد يمنع التكرار على مستوى القاعدة نفسها */
      { name: 'meetingStudent', keyPath: ['meetingId', 'studentId'], unique: true }
    ] },
    settings:   { keyPath: 'key' },
    metadata:   { keyPath: 'key' },
    /* v2: سجل التدقيق (إعادة فتح الاجتماعات، الاعتماد، الإنهاء…). يُكتب مع تغيير الاجتماع في نفس المعاملة. */
    auditLog:   { keyPath: 'id',  indexes: [{ name: 'meetingId', keyPath: 'meetingId' }, { name: 'timestamp', keyPath: 'timestamp' }, { name: 'eventType', keyPath: 'eventType' }] },
    /* v3: سجل التواصل والافتقاد (رسائل واتساب الفردية). لقطات لا تتأثر بتغيير بيانات المخدوم لاحقًا. */
    outreach:   { keyPath: 'id',  indexes: [{ name: 'studentId', keyPath: 'studentId' }, { name: 'batchId', keyPath: 'batchId' }, { name: 'createdAt', keyPath: 'createdAt' }, { name: 'status', keyPath: 'status' }] }
  };
  const STORE_NAMES = Object.keys(STORES);

  let dbPromise = null;
  let dbHandle = null;
  let versionChangeHandler = null;

  class KTDBError extends Error {
    constructor(message, cause, code) { super(message); this.name = 'KTDBError'; this.cause = cause; this.code = code || 'db_error'; }
  }

  function wrap(err, fallback, code) {
    if (err instanceof KTDBError) return err;
    const name = err && err.name;
    if (name === 'QuotaExceededError') return new KTDBError('مساحة التخزين في المتصفح ممتلئة. احذف بيانات غير ضرورية أو حرّر مساحة ثم حاول مرة أخرى.', err, 'quota');
    if (name === 'ConstraintError') return new KTDBError('تعذر الحفظ بسبب سجل مكرر أو متعارض. لم يتم تغيير أي بيانات.', err, 'constraint');
    if (name === 'VersionError') return new KTDBError('قاعدة البيانات الموجودة أحدث من هذه النسخة من التطبيق. حدّث الصفحة أو الملفات.', err, 'version');
    if (name === 'InvalidStateError' || name === 'SecurityError') return new KTDBError('المتصفح لا يسمح بالتخزين المحلي في هذا الوضع (قد يكون التصفح الخاص أو الإعدادات تمنعه).', err, 'unavailable');
    return new KTDBError(fallback || 'حدث خطأ في قاعدة البيانات المحلية.', err, code);
  }

  function upgrade(db, oldVersion, tx) {
    /* كل فرع if يُنفَّذ مرة واحدة فقط عند الترقية من إصدار أقدم. لا تحذف مخازن فيها بيانات أبدًا. */
    if (oldVersion < 1) {
      STORE_NAMES.forEach(name => {
        const def = STORES[name];
        const os = db.createObjectStore(name, { keyPath: def.keyPath });
        (def.indexes || []).forEach(ix => os.createIndex(ix.name, ix.keyPath, { unique: !!ix.unique }));
      });
    }
    /* الإصدار 2: مخزن سجل التدقيق. آمن وقابل لإعادة التنفيذ (لا ينشئه إن كان موجودًا) ولا يلمس أي مخزن آخر. */
    if (oldVersion >= 1 && oldVersion < 2) {
      if (!db.objectStoreNames.contains('auditLog')) {
        const def = STORES.auditLog;
        const os = db.createObjectStore('auditLog', { keyPath: def.keyPath });
        def.indexes.forEach(ix => os.createIndex(ix.name, ix.keyPath, { unique: !!ix.unique }));
      }
    }
    /* الإصدار 3: مخزن outreach فقط. لا يُعاد إنشاء أي مخزن موجود ولا تُمس بياناته. */
    if (oldVersion >= 1 && oldVersion < 3) {
      if (!db.objectStoreNames.contains('outreach')) {
        const def = STORES.outreach;
        const os = db.createObjectStore('outreach', { keyPath: def.keyPath });
        def.indexes.forEach(ix => os.createIndex(ix.name, ix.keyPath, { unique: !!ix.unique }));
      }
    }
  }

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new KTDBError('هذا المتصفح لا يدعم IndexedDB.', null, 'unsupported')); return; }
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { reject(wrap(e, 'تعذر فتح قاعدة البيانات.', 'open')); return; }
      req.onupgradeneeded = ev => {
        try { upgrade(req.result, ev.oldVersion, req.transaction); }
        catch (e) { try { req.transaction.abort(); } catch (_) { /* تجاهل */ } reject(wrap(e, 'فشلت ترقية قاعدة البيانات.', 'upgrade')); }
      };
      req.onblocked = () => { /* تبويب آخر يستخدم إصدارًا أقدم؛ سينتظر الطلب حتى يُغلق */ };
      req.onerror = () => reject(wrap(req.error, 'تعذر فتح قاعدة البيانات.', 'open'));
      req.onsuccess = () => {
        const db = req.result;
        dbHandle = db;
        db.onversionchange = () => { try { db.close(); } catch (_) { /* تجاهل */ } dbHandle = null; dbPromise = null; if (versionChangeHandler) versionChangeHandler(); };
        db.onclose = () => { dbHandle = null; dbPromise = null; };
        resolve(db);
      };
    });
    dbPromise.catch(() => { dbPromise = null; });
    return dbPromise;
  }

  function close() {
    if (dbHandle) { try { dbHandle.close(); } catch (_) { /* تجاهل */ } }
    dbHandle = null; dbPromise = null;
  }

  function reqP(req) {
    return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  }
  function txDone(tx) {
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error || new DOMException('Transaction aborted', 'AbortError'));
    });
  }

  /* تنفيذ دالة داخل معاملة واحدة. fn(stores) تستقبل كائنًا {اسم: objectStore} ويمكن أن تعيد قيمة أو Promise.
     أي استثناء يُلغي المعاملة كاملة (rollback) ويُرمى خطأ مفهوم. */
  async function transaction(storeNames, mode, fn) {
    const db = await open();
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    let tx;
    try { tx = db.transaction(names, mode); } catch (e) { throw wrap(e, 'تعذر بدء عملية على قاعدة البيانات.', 'tx'); }
    const done = txDone(tx);
    done.catch(() => { /* يُعالَج أدناه */ });
    const stores = {};
    names.forEach(n => { stores[n] = tx.objectStore(n); });
    let result;
    try {
      result = await fn(stores, tx);
    } catch (e) {
      try { tx.abort(); } catch (_) { /* انتهت بالفعل */ }
      try { await done; } catch (_) { /* متوقع: AbortError */ }
      throw wrap(e, 'فشلت العملية وتم التراجع عن أي تغيير.', 'tx_failed');
    }
    try { await done; } catch (e) { throw wrap(e, 'فشل حفظ البيانات وتم التراجع عن أي تغيير.', 'tx_failed'); }
    return result;
  }

  /* ---------- عمليات مساعدة على مخزن واحد ---------- */
  const getAll   = (store) => transaction(store, 'readonly', s => reqP(s[store].getAll()));
  const get      = (store, key) => transaction(store, 'readonly', s => reqP(s[store].get(key)));
  const count    = (store) => transaction(store, 'readonly', s => reqP(s[store].count()));
  const put      = (store, value) => transaction(store, 'readwrite', s => reqP(s[store].put(value)));
  const del      = (store, key) => transaction(store, 'readwrite', s => reqP(s[store].delete(key)));
  const clear    = (store) => transaction(store, 'readwrite', s => reqP(s[store].clear()));
  const getAllByIndex = (store, index, query) => transaction(store, 'readonly', s => reqP(s[store].index(index).getAll(query)));
  /* كتابة مجموعة سجلات في معاملة واحدة (كلها أو لا شيء) */
  const bulkPut  = (store, values) => transaction(store, 'readwrite', async s => { for (const v of values) await reqP(s[store].put(v)); return values.length; });

  async function getMeta(key) { const r = await get('metadata', key); return r ? r.value : undefined; }
  async function setMeta(key, value) { return put('metadata', { key, value }); }

  async function countsAll() {
    const out = {};
    for (const n of STORE_NAMES) out[n] = await count(n);
    return out;
  }

  /* حذف قاعدة البيانات بالكامل (للاختبارات فقط) */
  async function destroy() {
    close();
    return new Promise((res, rej) => {
      const r = indexedDB.deleteDatabase(DB_NAME);
      r.onsuccess = () => res(); r.onerror = () => rej(r.error); r.onblocked = () => res();
    });
  }

  async function estimate() {
    try {
      if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); return { usage: e.usage, quota: e.quota }; }
    } catch (_) { /* غير مدعوم */ }
    return null;
  }

  root.KTDB = {
    DB_NAME, DB_VERSION, STORES, STORE_NAMES, KTDBError,
    open, close, transaction, reqP, destroy, estimate, countsAll,
    getAll, get, count, put, del, clear, getAllByIndex, bulkPut, getMeta, setMeta,
    isOpen: () => !!dbHandle,
    onVersionChange: fn => { versionChangeHandler = fn; }
  };
})(typeof window !== 'undefined' ? window : globalThis);

