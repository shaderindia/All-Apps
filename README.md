# Shader7 — Free Online Tools & CNC Calculators

![Shader7](https://shader7.com/og-image.jpg)

**Shader7** is a free, privacy-first collection of browser tools for everyday work and for CNC machinists. Every tool runs entirely in your browser: no sign-up, no paywall, and your photos, resumes and numbers never leave your device.

🌐 **Live site:** [shader7.com](https://shader7.com)

---

## 🧰 Tools

### Everyday tools

| Tool | Folder | What it does |
|---|---|---|
| Passport Photo PRO | [`photopassportsizepro/`](photopassportsizepro/) | Crop photos to official passport/visa sizes and lay out print sheets |
| CV Banao | [`cvbanao/`](cvbanao/) | ATS-friendly resume builder with 6 templates and PDF export |
| Hourly Salary Calculator | [`hourlysalarycalculator/`](hourlysalarycalculator/) | Hourly ↔ yearly pay, work-hours tracker and attendance sheet |
| FairShare | [`fairshare/`](fairshare/) | Split group and trip expenses and settle up |
| Receipt Maker Pro | [`receiptpro/`](receiptpro/) | Professional PDF receipts for freelance work |
| Photo Compressor | [`photocompressor/`](photocompressor/) | Compress JPG, PNG and WebP images |
| Image to PDF | [`image-to-pdf/`](image-to-pdf/) | Combine images into a PDF |
| Quick Private Chat (Ber of Chat) | [`berofchat/`](berofchat/) | Peer-to-peer browser chat (PeerJS) |
| Wedding Shagun QR Maker | [`wedding-shagun/`](wedding-shagun/) | Wedding blessing cards and banners with a UPI Shagun QR code |

### ⚙️ CNC Machinist Toolkit — [`cnc-machinist/`](cnc-machinist/)

| Tool | Folder |
|---|---|
| Drill & Tap Speeds and Feeds Calculator (metric) | `drill/` |
| Milling Speeds, Feeds & Machine Limits | `millingcalculation/` |
| PCD / Bolt Hole Calculator & G-code | `pcd/` |
| Circular Interpolation G-code (ID/OD) | `idodinterpolation/` |
| Circular Chamfer Macro Generator | `CircularChamfer/` |
| 90° XY Chamfer G-code Generator | `XYchamfer/` |
| Face Mill & Contour Macro Generator | `milldrillcontour/` |
| Universal Triangle Solver | `Triangle/` |
| Angle Length Calculator | `angleslengthcalculator/` |
| Siemens Sinumerik CYCLE95 Helper | `siemens/` |
| 3D CAD Modeler | `3DCADWEB/` |

### 📚 Blog

The root folder holds static guide articles (`cnc-*.html`, `passport-photo-*.html`, `resume-builder-ats-guide.html` and more), listed on [`blog.html`](blog.html).

---

## 🛠️ Tech stack

- **Plain HTML, CSS and vanilla JavaScript** — no framework, no build step needed to run the site
- **Tailwind CSS** — compiled into `css/` (config in `tailwind.config.js`)
- **Vendored libraries** in `js/` — Three.js, jsPDF, html2canvas, Cropper.js, KaTeX, PeerJS
- **PWA** — `manifest.json` and service worker `sw.js`
- **SEO** — Schema.org markup, Open Graph tags, `sitemap.xml`, `robots.txt`, `llms.txt`
- **Hosting config** — `vercel.json` and `_headers` set security and cache headers

---

## 💻 Run locally

```bash
git clone https://github.com/shaderindia/All-Apps.git
cd All-Apps
```

Then serve the folder with any static server:

- **Windows (PowerShell):** `.\server.ps1` → http://localhost:8080/
  Use `.\server.ps1 -Lan` (admin) to test on your phone over Wi-Fi.
- **Anything else:** `npx serve .` or `python -m http.server 8080`

Opening the HTML files directly also works for most tools, but a server is needed for the service worker and some features.

### Rebuild Tailwind CSS (only after changing Tailwind classes)

```bash
npm install
npx tailwindcss -i css/tailwind-input.css -o css/tailwind-purged.css --minify
```

---

## ✅ Tests

The core calculation logic (salary, hours, attendance, FairShare, drill feeds, milling, passport layout, photo compression, CAD core, CV export and more) is covered by Node's built-in test runner. Node 18+ is required.

```bash
node --test tests/*.test.cjs
```

---

## 📁 Project structure

```
.
├── index.html               # Home page
├── <tool>/                  # One folder per tool (index.html = landing, app.html = the app)
├── cnc-machinist/           # CNC toolkit, one subfolder per calculator
├── *.html                   # Blog articles and site pages (about, faq, privacy, terms…)
├── css/  js/  fonts/  webfonts/  icons/  assets/  screenshots/
├── tests/                   # Node test suites (*.test.cjs)
├── scratch/                 # One-off maintenance scripts (Python)
├── sw.js  manifest.json     # PWA
└── sitemap.xml  robots.txt  llms.txt
```

---

## 📄 More documentation

Salary calculator details:

- [Improvements documentation](IMPROVEMENTS_DOCUMENTATION.md)
- [Quick reference](QUICK_REFERENCE.md)
- [Before / after comparison](BEFORE_AFTER_COMPARISON.md)
- [Changelog](CHANGELOG.md)

---

## 🔒 Privacy

All processing happens client-side. Read the full [privacy policy](https://shader7.com/privacy-policy.html).

## 📬 Contact

Found a bug or have an idea? Open an [issue](https://github.com/shaderindia/All-Apps/issues) or use the [contact page](https://shader7.com/contact.html).
