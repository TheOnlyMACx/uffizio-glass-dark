# Uffizio Helpdesk — Pitch Black Liquid Glass Extension

A Chrome/Edge/Brave Manifest V3 extension that applies a **Pitch Black (`#000000`) iOS 2026 Liquid Glass** theme and font overrides consistently across **`https://helpdesk.uffizio.com/knowledge`** (works only on [`https://helpdesk.uffizio.com/knowledge`](https://helpdesk.uffizio.com/knowledge)).

## Preview

![Uffizio Helpdesk Liquid Glass Dock Controls — Language Menu, Floating Search Bar, and Scroll Top/Bottom Buttons](./dock-preview.jpg)

## Features
- **Pitch Black Mode ON/OFF**: Toggle instantly between pitch black Liquid Glass mode and the original light mode.
- **iOS 2026 Liquid Glass UI**: Translucent glass panels with `backdrop-filter` blur, saturation, specular highlights, and an SVG liquid-glass refraction/distortion filter (`#uffizio-liquid-refract`).
- **Font Switcher**: Choose **Default**, **Arial**, or **Custom** (any font name installed on your system, e.g., `Inter`, `Verdana`, `Georgia`, `Roboto`).
- **Consistent Everywhere**: Matches `https://helpdesk.uffizio.com/*`, applies at `document_start` to prevent white flashes, and syncs live across all open tabs via `chrome.storage.sync`.

## How to Install (Chrome / Edge / Brave)
1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select this folder: `/home/uffizio/.gemini/antigravity/scratch/uffizio-glass-dark`.
5. Open or refresh any page on `https://helpdesk.uffizio.com/` and click the extension icon in your toolbar to toggle Pitch Black mode or change fonts.
