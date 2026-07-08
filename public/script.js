(() => {
  'use strict';

  /* ---------------- State ---------------- */
  let currentPath = '';       // relative path, '' = root
  let currentItems = [];
  let openPopoverName = null;
  let searchMode = false;

  /* ---------------- DOM ---------------- */
  const grid = document.getElementById('grid');
  const breadcrumbEl = document.getElementById('breadcrumb');
  const emptyState = document.getElementById('emptyState');
  const dropzone = document.getElementById('dropzone');
  const toast = document.getElementById('toast');
  const searchInput = document.getElementById('searchInput');

  const newFolderBtn = document.getElementById('newFolderBtn');
  const uploadBtn = document.getElementById('uploadBtn');
  const fileInput = document.getElementById('fileInput');

  const folderModal = document.getElementById('folderModal');
  const folderNameInput = document.getElementById('folderNameInput');
  const folderCreateBtn = document.getElementById('folderCreateBtn');
  const folderCancelBtn = document.getElementById('folderCancelBtn');

  const renameModal = document.getElementById('renameModal');
  const renameInput = document.getElementById('renameInput');
  const renameConfirmBtn = document.getElementById('renameConfirmBtn');
  const renameCancelBtn = document.getElementById('renameCancelBtn');
  let renameTargetPath = null;

  /* ---------------- Icons ---------------- */
  const ICONS = {
    folder: '📁',
    pdf: '📕', doc: '📘', docx: '📘', txt: '📄', md: '📄',
    xls: '📗', xlsx: '📗', csv: '📗',
    ppt: '📙', pptx: '📙',
    jpg: '🖼️', jpeg: '🖼️', png: '🖼️', gif: '🖼️', svg: '🖼️', webp: '🖼️',
    mp3: '🎵', wav: '🎵',
    mp4: '🎬', mov: '🎬', avi: '🎬',
    zip: '🗜️', rar: '🗜️', '7z': '🗜️',
    js: '💛', json: '💛', html: '🧡', css: '💙', py: '🐍',
    default: '📄',
  };
  function iconFor(item) {
    if (item.type === 'folder') return ICONS.folder;
    return ICONS[item.ext] || ICONS.default;
  }

  /* ---------------- Toast ---------------- */
  let toastTimer;
  function showToast(msg, type = '') {
    toast.textContent = msg;
    toast.className = 'toast is-visible' + (type ? ' is-' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.className = 'toast'; }, 2600);
  }

  /* ---------------- API helpers ---------------- */
  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : undefined,
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  /* ---------------- Rendering ---------------- */
  function renderBreadcrumb() {
    breadcrumbEl.innerHTML = '';
    const rootCrumb = document.createElement('span');
    rootCrumb.className = 'breadcrumb__item' + (currentPath === '' ? ' is-current' : '');
    rootCrumb.textContent = 'Home';
    rootCrumb.addEventListener('click', () => navigate(''));
    breadcrumbEl.appendChild(rootCrumb);

    if (!currentPath) return;

    const parts = currentPath.split('/').filter(Boolean);
    let acc = '';
    parts.forEach((part, i) => {
      acc = acc ? `${acc}/${part}` : part;
      const sep = document.createElement('span');
      sep.className = 'breadcrumb__sep';
      sep.textContent = '/';
      breadcrumbEl.appendChild(sep);

      const crumb = document.createElement('span');
      crumb.className = 'breadcrumb__item' + (i === parts.length - 1 ? ' is-current' : '');
      crumb.textContent = part;
      const target = acc;
      crumb.addEventListener('click', () => navigate(target));
      breadcrumbEl.appendChild(crumb);
    });
  }

  function formatDate(iso) {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function renderGrid(items, opts = {}) {
    grid.innerHTML = '';
    openPopoverName = null;
    emptyState.hidden = items.length !== 0;

    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = `card card--${item.type}`;

      const icon = document.createElement('div');
      icon.className = 'card__icon';
      icon.textContent = iconFor(item);

      const name = document.createElement('div');
      name.className = 'card__name';
      name.textContent = item.name;

      const meta = document.createElement('div');
      meta.className = 'card__meta';
      meta.textContent = item.type === 'folder'
        ? (opts.isSearch ? 'Folder' : '')
        : (item.sizeLabel || '') + (item.modified && !opts.isSearch ? ' · ' + formatDate(item.modified) : '');

      const menuBtn = document.createElement('button');
      menuBtn.className = 'card__menu-btn';
      menuBtn.textContent = '⋯';
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        togglePopover(card, item, opts);
      });

      card.append(icon, name, meta, menuBtn);

      card.addEventListener('click', () => {
        if (openPopoverName) { closePopover(); return; }
        const itemPath = opts.isSearch ? item.path : joinPath(currentPath, item.name);
        if (item.type === 'folder') {
          searchMode = false;
          searchInput.value = '';
          navigate(itemPath);
        } else {
          window.open(`/api/download?path=${encodeURIComponent(itemPath)}`, '_blank');
        }
      });

      grid.appendChild(card);
    });
  }

  function togglePopover(card, item, opts) {
    closePopover();
    openPopoverName = item.name;

    const pop = document.createElement('div');
    pop.className = 'card__popover';

    const itemPath = opts.isSearch ? item.path : joinPath(currentPath, item.name);

    if (item.type === 'file') {
      const dl = document.createElement('button');
      dl.textContent = '⬇ Download';
      dl.addEventListener('click', (e) => {
        e.stopPropagation();
        window.open(`/api/download?path=${encodeURIComponent(itemPath)}`, '_blank');
      });
      pop.appendChild(dl);
    }

    const ren = document.createElement('button');
    ren.textContent = '✎ Rename';
    ren.addEventListener('click', (e) => {
      e.stopPropagation();
      openRenameModal(itemPath, item.name);
    });
    pop.appendChild(ren);

    const del = document.createElement('button');
    del.className = 'danger';
    del.textContent = '🗑 Delete';
    del.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
      try {
        await api('/api/delete', { method: 'DELETE', body: JSON.stringify({ path: itemPath }) });
        showToast('Deleted', 'success');
        refresh();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
    pop.appendChild(del);

    card.appendChild(pop);
  }

  function closePopover() {
    document.querySelectorAll('.card__popover').forEach((p) => p.remove());
    openPopoverName = null;
  }
  document.addEventListener('click', closePopover);

  function joinPath(base, name) {
    return base ? `${base}/${name}` : name;
  }

  /* ---------------- Navigation / loading ---------------- */
  async function navigate(newPath) {
    currentPath = newPath;
    await refresh();
  }

  async function refresh() {
    try {
      const data = await api(`/api/list?path=${encodeURIComponent(currentPath)}`);
      currentItems = data.items;
      renderBreadcrumb();
      renderGrid(currentItems, { isSearch: false });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  /* ---------------- Search ---------------- */
  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    if (!q) {
      searchMode = false;
      renderBreadcrumb();
      renderGrid(currentItems, { isSearch: false });
      return;
    }
    searchTimer = setTimeout(async () => {
      try {
        searchMode = true;
        const data = await api(`/api/search?q=${encodeURIComponent(q)}&path=${encodeURIComponent(currentPath)}`);
        renderGrid(data.items, { isSearch: true });
      } catch (err) {
        showToast(err.message, 'error');
      }
    }, 300);
  });

  /* ---------------- New folder ---------------- */
  newFolderBtn.addEventListener('click', () => {
    folderNameInput.value = '';
    folderModal.hidden = false;
    folderNameInput.focus();
  });
  folderCancelBtn.addEventListener('click', () => { folderModal.hidden = true; });
  folderCreateBtn.addEventListener('click', createFolder);
  folderNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') createFolder(); });

  async function createFolder() {
    const name = folderNameInput.value.trim();
    if (!name) return;
    try {
      await api('/api/mkdir', { method: 'POST', body: JSON.stringify({ path: currentPath, name }) });
      folderModal.hidden = true;
      showToast('Folder created', 'success');
      refresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  /* ---------------- Rename ---------------- */
  function openRenameModal(itemPath, currentName) {
    renameTargetPath = itemPath;
    renameInput.value = currentName;
    renameModal.hidden = false;
    renameInput.focus();
    renameInput.select();
  }
  renameCancelBtn.addEventListener('click', () => { renameModal.hidden = true; });
  renameConfirmBtn.addEventListener('click', confirmRename);
  renameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') confirmRename(); });

  async function confirmRename() {
    const newName = renameInput.value.trim();
    if (!newName) return;
    try {
      await api('/api/rename', { method: 'POST', body: JSON.stringify({ path: renameTargetPath, newName }) });
      renameModal.hidden = true;
      showToast('Renamed', 'success');
      refresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  /* ---------------- Upload ---------------- */
  uploadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length) uploadFiles(fileInput.files);
    fileInput.value = '';
  });

  async function uploadFiles(fileList) {
    const formData = new FormData();
    Array.from(fileList).forEach((f) => formData.append('files', f));
    try {
      showToast(`Uploading ${fileList.length} file(s)…`);
      await api(`/api/upload?path=${encodeURIComponent(currentPath)}`, { method: 'POST', body: formData });
      showToast('Upload complete', 'success');
      refresh();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  /* ---------------- Drag & drop ---------------- */
  let dragCounter = 0;
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragCounter++;
    dropzone.classList.add('is-dragging');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter--;
    if (dragCounter <= 0) { dragCounter = 0; dropzone.classList.remove('is-dragging'); }
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    dropzone.classList.remove('is-dragging');
    if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
  });

  /* ---------------- Init ---------------- */
  refresh();
})();
