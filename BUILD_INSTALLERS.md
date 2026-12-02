# Publishing on GitHub & Getting Windows (.exe) + Android Debug (.apk)

## Automatic Cloud Build on GitHub (No Local Tools Needed)

Pushing this project to GitHub (`main`) runs `.github/workflows/build-and-deploy.yml`, which automatically builds and publishes:
1. **`Program-Ledger-Setup.exe`** & **`Program-Ledger-Portable.exe`** (Windows)
2. **`Program-Ledger-debug.apk`** (Android)
3. The static web app to **GitHub Pages**

### Setup Checklist on GitHub
1. **Push this project to GitHub (`main`).**
2. **Download your `.exe` and `.apk`:** Wait ~3–4 minutes, then open your repository's **Releases** page (right sidebar → **Releases**, or the **Actions** tab → click the latest run → **Artifacts**).
   - Note: The `.exe` and `.apk` builds work on both **Private** and **Public** repositories.
3. **For GitHub Pages (web link):**
   - On a GitHub Free account, GitHub Pages requires the repository to be **Public** (Settings → General → Danger Zone → Change visibility).
   - Enable **Settings → Pages → Source → GitHub Actions**.
   - Add `<your-username>.github.io` under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In & Google Tasks work on your Pages URL.

*(Gemini is already pre-wired to your hosted backend URL. If you ever change it, add a repository variable `VITE_API_BASE` under **Settings → Secrets and variables → Actions → Variables**.)*

---

## Optional: Local Build Commands (Windows PC)
- **Windows `.exe`:**
  ```bash
  npm install --legacy-peer-deps
  npm install -D --legacy-peer-deps electron electron-builder
  npm run build:exe
  ```
- **Android Debug `.apk`:**
  ```bash
  npm install --legacy-peer-deps
  npm install --legacy-peer-deps @capacitor/core@^7 @capacitor/android@^7
  npm install -D --legacy-peer-deps @capacitor/cli@^7
  npm run build:apk:init
  cd android && .\gradlew.bat assembleDebug
  ```
