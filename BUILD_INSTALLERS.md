# Publishing on GitHub & Getting Windows (.exe) + Android Debug (.apk)

## Fastest Way — Automatic Cloud Build on GitHub (No Local Tools Needed)

Compiled `.exe` (~90 MB) and `.apk` binaries are not bundled directly inside the source export because this web build sandbox does not include the Android SDK/Java or Windows NSIS toolchains (and GitHub rejects source files near 100 MB).

Instead, pushing this project to GitHub automatically runs `.github/workflows/build-and-deploy.yml`, which:
1. Publishes the live web app to **GitHub Pages** (`https://<your-username>.github.io/<repo-name>/`)
2. Builds the **Windows `.exe`** (installer + portable) and **Android `Program-Ledger-debug.apk`** in the cloud with Gemini already pointed at your hosted backend
3. Publishes both files as one-click downloads on your repo's **Releases** page (`latest`)

### 2-Step Setup on GitHub
1. **Export/push this project to a GitHub repository** (`main` branch).
2. **Enable GitHub Pages**: Go to your repo → **Settings → Pages → Source** → select **GitHub Actions**.
   - Also add `<your-username>.github.io` in **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In & Google Tasks work on your GitHub Pages link.
3. Wait ~3 minutes, then open your repo's **Releases** page on the right sidebar to download **`Program-Ledger-debug.apk`** and the **Windows `.exe`** installers directly (also available under **Actions → Artifacts**).

*(Optional: If you ever move the Gemini backend URL, set a repository variable `VITE_API_BASE` under **Settings → Secrets and variables → Actions → Variables**.)*

---

## Optional: Local Build Commands (Windows PC)
If you ever prefer building locally instead of GitHub Actions:
- **Windows `.exe`:**
  ```bash
  npm install
  npm install -D electron electron-builder
  npm run build:exe
  ```
- **Android Debug `.apk`:**
  ```bash
  npm install
  npm install @capacitor/core @capacitor/android
  npm install -D @capacitor/cli
  npm run build:apk:init
  cd android && .\gradlew.bat assembleDebug
  ```
