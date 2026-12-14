(() => {
  'use strict';
  const DB_NAME = 'qaimati-local';
  const DB_VERSION = 1;
  const STORE = 'items';
  const listEl = document.querySelector('#items-list');
  const emptyEl = document.querySelector('#empty-state');
  const countEl = document.querySelector('#item-count');
  const dialog = document.querySelector('#add-dialog');
  const form = document.querySelector('#add-form');
  const textInput = document.querySelector('#item-text');
  const saveButton = document.querySelector('#save-item');
  const toastEl = document.querySelector('#toast');
  const previewUrls = { main: null, side: null };
  let db;
  let toastTimer;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('المتصفح لا يدعم التخزين المحلي المطلوب.'));
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('تعذر فتح التخزين المحلي.'));
      request.onblocked = () => reject(new Error('أغلق النسخة القديمة من التطبيق ثم أعد المحاولة.'));
    });
  }

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('حدث خطأ أثناء حفظ البيانات.'));
    });
  }

  function getItems() {
    return requestResult(db.transaction(STORE, 'readonly').objectStore(STORE).getAll());
  }

  function putItem(item) {
    return requestResult(db.transaction(STORE, 'readwrite').objectStore(STORE).put(item));
  }

  function removeItem(id) {
    return requestResult(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id));
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  function createImage(blob, className, alt) {
    const img = document.createElement('img');
    img.className = className;
    img.alt = alt;
    img.loading = 'lazy';
    img.src = URL.createObjectURL(blob);
    return img;
  }

  function makePlaceholder(className, glyph) {
    const node = document.createElement('span');
    node.className = className;
    node.setAttribute('aria-hidden', 'true');
    node.textContent = glyph;
    return node;
  }

  function renderItem(item) {
    const card = document.createElement('article');
    card.className = 'item-card';
    const copy = document.createElement('div');
    copy.className = 'item-copy';
    const label = document.createElement('div');
    label.className = 'item-label';
    label.textContent = 'عنصر في قائمتك';
    const text = document.createElement('p');
    text.className = 'item-text';
    text.textContent = item.text;
    const date = document.createElement('p');
    date.className = 'item-meta';
    date.textContent = new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'short' }).format(new Date(item.createdAt));
    const tools = document.createElement('div');
    tools.className = 'item-tools';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-button';
    remove.textContent = 'حذف العنصر';
    remove.setAttribute('aria-label', `حذف: ${item.text.slice(0, 40)}`);
    remove.addEventListener('click', async () => {
      try {
        await removeItem(item.id);
        await renderItems();
        showToast('تم حذف العنصر');
      } catch (error) { showToast(error.message); }
    });
    tools.append(remove);
    copy.append(label, text, date, tools);

    const stack = document.createElement('div');
    stack.className = 'image-stack';
    if (item.mainImage) stack.append(createImage(item.mainImage, 'main-photo', 'الصورة الرئيسية'));
    else stack.append(makePlaceholder('photo-placeholder', '✳'));
    if (item.sideImage) stack.append(createImage(item.sideImage, 'side-photo', 'الصورة الإضافية'));
    else stack.append(makePlaceholder('side-placeholder', '＋'));
    card.append(copy, stack);
    return card;
  }

  async function renderItems() {
    const items = (await getItems()).sort((a, b) => b.createdAt - a.createdAt);
    listEl.replaceChildren(...items.map(renderItem));
    emptyEl.hidden = items.length !== 0;
    listEl.hidden = items.length === 0;
    countEl.textContent = `${new Intl.NumberFormat('ar').format(items.length)} ${items.length === 1 ? 'عنصر' : 'عناصر'}`;
  }

  function openDialog() {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    setTimeout(() => textInput.focus(), 50);
  }

  function closeDialog() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function resetForm() {
    form.reset();
    for (const key of ['main', 'side']) {
      if (previewUrls[key]) URL.revokeObjectURL(previewUrls[key]);
      previewUrls[key] = null;
      const preview = document.querySelector(`#${key}-preview`);
      preview.replaceChildren(document.createTextNode('+'));
    }
  }

  function setupImagePicker(inputId, previewId, key) {
    const input = document.querySelector(inputId);
    const preview = document.querySelector(previewId);
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        input.value = '';
        showToast('اختر ملف صورة صالحًا');
        return;
      }
      if (previewUrls[key]) URL.revokeObjectURL(previewUrls[key]);
      previewUrls[key] = URL.createObjectURL(file);
      const img = document.createElement('img');
      img.src = previewUrls[key];
      img.alt = 'معاينة الصورة المختارة';
      preview.replaceChildren(img);
    });
  }

  document.querySelector('#open-add').addEventListener('click', openDialog);
  document.querySelector('#empty-add').addEventListener('click', openDialog);
  document.querySelector('#close-dialog').addEventListener('click', closeDialog);
  document.querySelector('#cancel-add').addEventListener('click', closeDialog);
  dialog.addEventListener('click', event => { if (event.target === dialog) closeDialog(); });
  dialog.addEventListener('close', resetForm);
  setupImagePicker('#main-image', '#main-preview', 'main');
  setupImagePicker('#side-image', '#side-preview', 'side');

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const text = textInput.value.trim();
    if (!text) return;
    saveButton.disabled = true;
    try {
      const mainFile = document.querySelector('#main-image').files[0] || null;
      const sideFile = document.querySelector('#side-image').files[0] || null;
      await putItem({ id: crypto.randomUUID(), text, mainImage: mainFile, sideImage: sideFile, createdAt: Date.now() });
      closeDialog();
      await renderItems();
      showToast('تمت إضافة العنصر وحفظه على جهازك');
    } catch (error) {
      showToast(error.name === 'QuotaExceededError' ? 'مساحة التخزين ممتلئة؛ جرّب صورًا أصغر.' : error.message || 'تعذر حفظ العنصر');
    } finally { saveButton.disabled = false; }
  });

  function updateConnection() {
    const online = navigator.onLine;
    const status = document.querySelector('#connection-status');
    status.classList.toggle('offline', !online);
    document.querySelector('#connection-label').textContent = online ? 'متصل' : 'دون اتصال';
  }
  window.addEventListener('online', updateConnection);
  window.addEventListener('offline', updateConnection);
  updateConnection();

  async function start() {
    try {
      db = await openDatabase();
      await renderItems();
    } catch (error) {
      showToast(error.message || 'تعذر فتح التطبيق');
      emptyEl.hidden = false;
      listEl.hidden = true;
    }
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => showToast('تعذر تفعيل التخزين دون اتصال')));
    }
  }
  start();
})();
