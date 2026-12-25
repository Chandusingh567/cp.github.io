# DayFlow — Offline Daily Task Tracker (PWA)

A clean, lightweight, mobile-first **Daily Task Tracker Progressive Web App (PWA)** built with pure HTML5, CSS3, and Vanilla JavaScript. It requires **zero backend, zero external database, and zero paid APIs**. All tasks, categories, timestamps, and preferences are saved permanently on your device in `localStorage` and work **100% offline** after the first load.

---

## Features

- **4 Built-in Color-Coded Categories:** `Personal Work`, `Practice`, `Study`, and `Create`.
- **Full Task CRUD:** Add, edit (including category, note, and optional priority), delete (with confirmation), and toggle Pending ↔ Completed in one tap.
- **Separate Status Views & Category Filter:** `Pending`, `Completed`, and `All` tabs with live count badges, plus a horizontal category filter bar.
- **Daily Progress Tracking:** Animated progress bar (`X of Y completed`) and completion timestamps on finished tasks.
- **Past Records & History:** Navigate to any date with `<`, `>`, or the native date picker; jump back with **Today**; browse all recorded dates newest-first in the **History** tab.
- **Move to Today:** Carry forward uncompleted tasks from previous dates in one tap (with Undo).
- **Offline PWA Support:** Installable to your Android/iOS Home Screen with full Service Worker app-shell caching (`sw.js`).
- **Backup & Export:** Download/import JSON backups (Merge or Replace) and export CSV reports (`Date`, `Title`, `Category`, `Priority`, `Status`, `Completed Time`).
- **Light / Dark Mode:** Saved automatically in `localStorage`.

---

## Project Structure

```text
Task App/
├── index.html
├── style.css
├── app.js
├── manifest.json
├── sw.js
├── README.md
└── icons/
    ├── icon.svg
    ├── icon-192.png
    ├── icon-512.png
    └── icon-maskable-512.png
```

---

## 1. Run Locally & Test in the Browser

Service Workers and the PWA **Install App** prompt require HTTP (`localhost`) or HTTPS—avoid opening `index.html` directly via `file://`.

### Option A: Using Node.js (one command)
```bash
npx --yes serve "g:\Projects\Task App"
```
Then open the printed URL (usually `http://localhost:3000`) in Chrome or Edge.

### Option B: Using Python
```bash
python -m http.server 8080
```
Open `http://localhost:8080` in your browser.

### Option C: VS Code Live Server
Open the folder in VS Code, install the **Live Server** extension, right-click `index.html`, and select **Open with Live Server**.

---

## 2. Host for Free & Install on Your Android Phone

To get the native **"Install App"** prompt on Android Chrome, host the static files over **HTTPS** (free):

### Option A: Netlify Drop (Fastest — no Git required)
1. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag and drop the entire `Task App` folder onto the page.
3. Open the generated `https://*.netlify.app` link in **Chrome on your Android phone**.
4. Tap the **Install** button in the top header (or in **Settings → Install App**) to add **DayFlow** to your Home Screen.

### Option B: GitHub Pages
1. Create a new public repository on GitHub (e.g., `dayflow-tasks`).
2. Upload all files and the `icons/` folder to the repository root.
3. Go to **Settings → Pages** → set Source to **Deploy from a branch**, pick `main` / `/ (root)`, and click **Save**.
4. Wait ~1 minute, open `https://<your-username>.github.io/dayflow-tasks/` in Chrome on Android, and tap **Install**.

> **iOS Safari tip:** Open the HTTPS URL in Safari → tap **Share** → **Add to Home Screen**.

---

## 3. Optional: Package as a Standalone Android `.apk` (Capacitor)

If you want a standalone `.apk` file instead of a PWA, you can wrap these exact files using Capacitor (requires [Node.js](https://nodejs.org/) and [Android Studio](https://developer.android.com/studio)):

```bash
# 1. Initialize npm and install Capacitor
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/android

# 2. Initialize Capacitor config (answer prompts or use flags)
npx cap init "DayFlow" "com.dayflow.tasks" --web-dir www

# 3. Copy web assets into the www folder
mkdir www
cp index.html style.css app.js manifest.json sw.js www/
cp -r icons www/

# 4. Add the Android platform and sync files
npx cap add android
npx cap sync android

# 5. Open in Android Studio to build the APK
npx cap open android
```

In Android Studio, go to **Build → Build Bundle(s) / APK(s) → Build APK(s)** to generate your installable `.apk`.
*(On Windows PowerShell, use `Copy-Item index.html, style.css, app.js, manifest.json, sw.js www\` and `Copy-Item -Recurse icons www\` instead of `cp`.)*
