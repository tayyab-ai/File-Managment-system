/**
 * File Management System — Backend Server
 * -----------------------------------------
 * A self-hosted file manager: browse, upload, create folders,
 * rename, delete, search, and download files — all stored on
 * the server's local disk inside the /storage directory.
 *
 * All file paths coming from the client are treated as UNTRUSTED
 * input and are resolved + validated against STORAGE_ROOT before
 * any filesystem operation, to prevent path-traversal attacks
 * (e.g. "../../etc/passwd").
 */

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 4000;

const STORAGE_ROOT = path.join(__dirname, 'storage');

// Make sure the storage root exists on startup.
if (!fs.existsSync(STORAGE_ROOT)) {
  fs.mkdirSync(STORAGE_ROOT, { recursive: true });
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/* ------------------------------------------------------------------ */
/* Path safety helpers                                                 */
/* ------------------------------------------------------------------ */

/**
 * Resolves a client-supplied relative path against STORAGE_ROOT and
 * guarantees the result cannot escape outside of it.
 * Throws an Error if the resolved path is outside STORAGE_ROOT.
 */
function safeResolve(relativePath = '') {
  const cleaned = (relativePath || '').replace(/^[/\\]+/, '');
  const resolved = path.resolve(STORAGE_ROOT, cleaned);
  const rootWithSep = STORAGE_ROOT.endsWith(path.sep) ? STORAGE_ROOT : STORAGE_ROOT + path.sep;
  if (resolved !== STORAGE_ROOT && !resolved.startsWith(rootWithSep)) {
    throw new Error('Invalid path: outside of storage root');
  }
  return resolved;
}

/** Validates a single file/folder NAME (no slashes, no traversal). */
function isValidName(name) {
  return (
    typeof name === 'string' &&
    name.trim().length > 0 &&
    !name.includes('/') &&
    !name.includes('\\') &&
    name !== '.' &&
    name !== '..'
  );
}

function humanSize(bytes) {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/* ------------------------------------------------------------------ */
/* GET /api/list?path=relative/dir                                     */
/* Lists the contents of a directory                                   */
/* ------------------------------------------------------------------ */
app.get('/api/list', (req, res) => {
  try {
    const relPath = req.query.path || '';
    const dirPath = safeResolve(relPath);

    if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
      return res.status(404).json({ error: 'Folder not found' });
    }

    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    const items = entries
      .filter((e) => !e.name.startsWith('.'))
      .map((entry) => {
        const fullPath = path.join(dirPath, entry.name);
        const stats = fs.statSync(fullPath);
        return {
          name: entry.name,
          type: entry.isDirectory() ? 'folder' : 'file',
          size: entry.isDirectory() ? null : stats.size,
          sizeLabel: entry.isDirectory() ? null : humanSize(stats.size),
          modified: stats.mtime,
          ext: entry.isDirectory() ? null : path.extname(entry.name).replace('.', '').toLowerCase(),
        };
      })
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    res.json({ path: relPath, items });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ------------------------------------------------------------------ */
/* POST /api/mkdir  { path, name }                                     */
/* ------------------------------------------------------------------ */
app.post('/api/mkdir', (req, res) => {
  try {
    const { path: relPath = '', name } = req.body;
    if (!isValidName(name)) return res.status(400).json({ error: 'Invalid folder name' });

    const parentDir = safeResolve(relPath);
    const newDir = path.join(parentDir, name);

    if (fs.existsSync(newDir)) {
      return res.status(409).json({ error: 'A file or folder with that name already exists' });
    }
    fs.mkdirSync(newDir);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ------------------------------------------------------------------ */
/* POST /api/upload?path=relative/dir  (multipart/form-data, field "files") */
/* ------------------------------------------------------------------ */
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      try {
        const dir = safeResolve(req.query.path || '');
        if (!fs.existsSync(dir)) return cb(new Error('Target folder does not exist'));
        cb(null, dir);
      } catch (err) {
        cb(err);
      }
    },
    filename: (req, file, cb) => {
      // Prevent overwriting: if a file with the same name exists, append a timestamp.
      const dir = safeResolve(req.query.path || '');
      let finalName = file.originalname;
      const ext = path.extname(finalName);
      const base = path.basename(finalName, ext);
      let counter = 1;
      while (fs.existsSync(path.join(dir, finalName))) {
        finalName = `${base} (${counter})${ext}`;
        counter += 1;
      }
      cb(null, finalName);
    },
  }),
  limits: { fileSize: 200 * 1024 * 1024 }, // 200 MB per file
});

app.post('/api/upload', upload.array('files', 20), (req, res) => {
  res.json({ success: true, uploaded: (req.files || []).map((f) => f.filename) });
});

/* ------------------------------------------------------------------ */
/* POST /api/rename  { path, newName }                                 */
/* "path" is the relative path to the existing item                    */
/* ------------------------------------------------------------------ */
app.post('/api/rename', (req, res) => {
  try {
    const { path: relPath, newName } = req.body;
    if (!isValidName(newName)) return res.status(400).json({ error: 'Invalid name' });

    const oldFull = safeResolve(relPath);
    if (!fs.existsSync(oldFull)) return res.status(404).json({ error: 'Item not found' });

    const newFull = path.join(path.dirname(oldFull), newName);
    if (fs.existsSync(newFull)) {
      return res.status(409).json({ error: 'A file or folder with that name already exists' });
    }
    fs.renameSync(oldFull, newFull);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ------------------------------------------------------------------ */
/* DELETE /api/delete  { path }                                        */
/* ------------------------------------------------------------------ */
app.delete('/api/delete', (req, res) => {
  try {
    const { path: relPath } = req.body;
    if (!relPath) return res.status(400).json({ error: 'Path is required' });

    const target = safeResolve(relPath);
    if (target === STORAGE_ROOT) return res.status(400).json({ error: 'Cannot delete storage root' });
    if (!fs.existsSync(target)) return res.status(404).json({ error: 'Item not found' });

    fs.rmSync(target, { recursive: true, force: true });
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ------------------------------------------------------------------ */
/* GET /api/download?path=relative/file                                */
/* ------------------------------------------------------------------ */
app.get('/api/download', (req, res) => {
  try {
    const relPath = req.query.path || '';
    const target = safeResolve(relPath);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      return res.status(404).json({ error: 'File not found' });
    }
    res.download(target);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ------------------------------------------------------------------ */
/* GET /api/search?q=term&path=relative/dir                            */
/* Recursively searches for files/folders whose name contains "q"      */
/* ------------------------------------------------------------------ */
app.get('/api/search', (req, res) => {
  try {
    const q = (req.query.q || '').toLowerCase().trim();
    const relPath = req.query.path || '';
    const startDir = safeResolve(relPath);
    if (!q) return res.json({ items: [] });

    const results = [];
    const MAX_RESULTS = 200;

    function walk(dir, relBase) {
      if (results.length >= MAX_RESULTS) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        if (results.length >= MAX_RESULTS) return;

        const fullPath = path.join(dir, entry.name);
        const relItemPath = path.posix.join(relBase, entry.name);

        if (entry.name.toLowerCase().includes(q)) {
          const stats = fs.statSync(fullPath);
          results.push({
            name: entry.name,
            path: relItemPath,
            type: entry.isDirectory() ? 'folder' : 'file',
            sizeLabel: entry.isDirectory() ? null : humanSize(stats.size),
          });
        }
        if (entry.isDirectory()) walk(fullPath, relItemPath);
      }
    }

    walk(startDir, relPath ? relPath.replace(/\\/g, '/') : '');
    res.json({ items: results });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/* ------------------------------------------------------------------ */

app.listen(PORT, () => {
  console.log(`\n  File Management System running at http://localhost:${PORT}\n`);
});
