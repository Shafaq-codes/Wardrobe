# My Wardrobe

A fast, minimal, privacy-first **Digital Wardrobe** web app built with vanilla HTML, CSS, and JavaScript. Everything runs locally in your browser (`IndexedDB`) — no login, no backend, and no tracking.

## Features
- **Clothes & Outfits:** Add, edit, delete, search, and filter clothes and outfits by category (with custom category support).
- **In-Browser AI Auto-Detection:** Automatically suggests item name and category using CLIP (`@huggingface/transformers`).
- **Photo Cropping & Background Removal:** Crop photos (`Cropper.js`) and remove backgrounds in-browser (`@imgly/background-removal`) with 1-click Undo.
- **Outfit Collage Builder:** Mix and match clothes into outfits with live collage previews.
- **100% Local Storage:** All images (compressed to WebP/JPEG) and data stay in your own browser's `IndexedDB`.

## Run Locally
```bash
python -m http.server 3000
```
Open `http://localhost:3000` in your browser.

## Deploy
Import this repository on [Vercel](https://vercel.com) (Framework Preset: **Other**, no build command required) and click **Deploy**.

## License
This project is open source under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see [LICENSE](LICENSE) for details.

### Third-Party Libraries
- [`@imgly/background-removal`](https://github.com/imgly/background-removal-js) — AGPL-3.0
- [`@huggingface/transformers`](https://github.com/huggingface/transformers.js) — Apache-2.0
- [`Cropper.js`](https://github.com/fengyuanchen/cropperjs) — MIT
