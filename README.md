# Vault — File Management System

A full-stack, self-hosted **File Management System** with a modern web UI. Upload, browse, create folders, rename, delete, search, and download files — all stored locally on your own server's disk.

![Node.js](https://img.shields.io/badge/backend-Node.js%20%2B%20Express-7c8cff)
![Frontend](https://img.shields.io/badge/frontend-HTML%20%7C%20CSS%20%7C%20JS-171b24)
![License](https://img.shields.io/badge/license-MIT-565d6f)

## ✨ Features

- 📁 **Browse folders** with breadcrumb navigation
- ⇪ **Upload files** via button click or **drag & drop**
- ➕ **Create new folders**
- ✎ **Rename** files and folders
- 🗑 **Delete** files and folders (with confirmation)
- 🔍 **Recursive search** by file/folder name
- ⬇ **Download** any file directly from the browser
- 🖼️ File-type icons (documents, images, audio, video, archives, code files, etc.)
- 🔒 **Path-traversal protected** — every request is validated so it can never read or write outside the app's storage directory
- 100% self-hosted — your files never leave your own machine/server

## 🧱 Tech Stack

- **Backend:** Node.js + Express + Multer (file uploads)
- **Frontend:** Vanilla HTML, CSS, and JavaScript — no frameworks, no build step
- **Storage:** Local filesystem (a `storage/` folder inside the project)

## 📁 Project Structure

```
file-management-system/
├── server.js           # Express backend + all API routes
├── package.json
├── storage/             # Uploaded files live here (created automatically)
└── public/
    ├── index.html        # App shell
    ├── style.css          # UI theme
    └── script.js           # Frontend logic (fetch calls, rendering, drag & drop)
```

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) v18 or newer (includes `npm`)

### Installation

1. Clone the repository
   ```bash
   git clone https://github.com/<your-username>/<repo-name>.git
   cd <repo-name>
   ```

2. Install dependencies
   ```bash
   npm install
   ```

3. Start the server
   ```bash
   npm start
   ```

4. Open your browser and go to:
   ```
   http://localhost:4000
   ```

That's it — the file manager is now running locally. Any file you upload is saved inside the `storage/` folder in the project directory.

### Optional: change the port

By default the server runs on port `4000`. To use a different port, set the `PORT` environment variable before starting:

```bash
PORT=5000 npm start
```

### Development mode (auto-restart on file changes)

```bash
npm run dev
```

## 🔌 API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/list?path=` | List files/folders in a directory |
| `POST` | `/api/mkdir` | Create a new folder — body: `{ path, name }` |
| `POST` | `/api/upload?path=` | Upload one or more files (`multipart/form-data`, field name `files`) |
| `POST` | `/api/rename` | Rename a file/folder — body: `{ path, newName }` |
| `DELETE` | `/api/delete` | Delete a file/folder — body: `{ path }` |
| `GET` | `/api/download?path=` | Download a file |
| `GET` | `/api/search?q=&path=` | Recursively search by name |

All `path` values are **relative to the `storage/` folder** and are validated on the server to prevent directory traversal.

## ⚠️ Notes on Production Use

This project is built for learning, portfolios, and personal/local use. If you plan to deploy it publicly, consider adding:
- User authentication (e.g. login before accessing files)
- HTTPS (via a reverse proxy like Nginx or a host that provides it)
- Per-user storage isolation
- Stricter upload size/type limits

## 📄 License

This project is open source under the [MIT License](https://opensource.org/licenses/MIT).
