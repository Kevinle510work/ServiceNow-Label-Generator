# ServiceNow Desktop Label Generator

Chrome/Edge Manifest V3 extension that generates printable desktop deployment labels from ServiceNow SCTASK tickets. It reads fields locally in the browser, lets you correct everything before printing, and creates a QR code that encodes only the serial number.

Designed for the **Brother QL-820NWB** label printer (3.9" × 2.4" landscape labels). Each label prints individually — one per label from the roll.

**Tech stack:** Manifest V3 · Vanilla JavaScript · ServiceNow REST API · QR Code (bundled)

![Label Example](screenshots/label-example.png)

## Features

- **One-click Bulk Mode** — click the extension icon to open the bulk label page directly
- **Single-label mode** — hover on an SCTASK page for the "Generate Desktop Label" button
- **Fast parallel fetching** — all tickets fetch simultaneously via Promise.all (no sequential rounds)
- **Brother QL-820NWB optimized** — 3.9" × 2.4" landscape label sizing, one label per print
- **QR code** — encodes only the serial number for quick scanning
- **Clean white print output** — no background shading on printed labels
- **Fully offline** — no data leaves your browser

## Privacy and security

- **No data exfiltration** — no ticket data, user data, serial numbers, or screenshots are sent to any external server.
- **No external network calls** — the extension communicates only with the ServiceNow instance you are logged into.
- **No external QR API** — `qrcode.js` is bundled locally with attribution comments.
- **No runtime CDN scripts** — all JavaScript is local to the extension.
- **Minimal permissions** — only `storage` (settings), `cookies` (session auth), `scripting` (CSRF token), `tabs` (open bulk page). Host permissions are scoped to `*.service-now.com` and `*.servicenow.com` only.
- **QR encodes only serial number** — no PII, no ticket URLs, no user data.
- **No persistent storage of ticket data** — the extension stores only your ServiceNow URL preference.
- **CSRF token cached in-memory only** — expires after 60 seconds, never written to disk.
- **Session-based auth** — uses your existing ServiceNow browser session (cookies). No passwords or tokens are stored.

## Installation

### Chrome

1. Open `chrome://extensions`
2. Turn on `Developer mode`
3. Click `Load unpacked`
4. Select this folder: `servicenow-desktop-label-generator`

### Edge

1. Open `edge://extensions`
2. Turn on `Developer mode`
3. Click `Load unpacked`
4. Select this folder: `servicenow-desktop-label-generator`

## Usage

### Bulk Mode (recommended)

1. **Click the extension icon** in the toolbar — the bulk page opens in a new tab
2. Paste SCTASK numbers (one per line, or comma/space separated)
3. Click **Fetch & Generate Labels**
4. Review/edit the pre-filled fields
5. Click **Print All Labels** — each label prints individually on your Brother QL-820NWB

> **Note:** You must be logged into ServiceNow in another tab for the API calls to work.

### Single Label Mode

1. Navigate to an SCTASK ticket in ServiceNow
2. Click the **Generate Desktop Label** button (bottom-right corner)
3. Review/edit fields in the preview panel
4. Click **Print**

## Printer Setup

Optimized for the **Brother QL-820NWB** (3.9" × 2.4" landscape labels), but the CSS can be adapted for any label printer by editing the dimensions in `bulk.css` and `label.css`.

### Brother QL-820NWB

1. In Chrome print dialog, select your **Brother QL-820NWB**
2. Set paper size to **3.9" × 2.4"** (or the matching DK label size, landscape)
3. Set margins to **None**
4. Uncheck "Headers and footers"
5. Uncheck "Background graphics" (labels print on solid white)
6. Print — each label feeds individually

## Settings

Click the **⚙️ Settings** link in the bulk page (top-right) to change your ServiceNow instance URL. Default is `https://nvidia.service-now.com`.

## Edit the ServiceNow URL match pattern

Open `manifest.json` and edit the `content_scripts[0].matches` list.

Current defaults:

```json
[
  "https://*.service-now.com/*",
  "https://*.servicenow.com/*"
]
```

For a specific instance, use a narrower pattern such as:

```json
[
  "https://your-instance.service-now.com/*"
]
```

After editing `manifest.json`, return to `chrome://extensions` or `edge://extensions` and click the extension reload button.

## Tune label background color

Open `bulk.css` or `label.css` and edit the CSS variable:

```css
:root {
  --label-bg: #f1d8a8;  /* beige (screen preview only) */
}
```

To disable the beige background on screen:

```css
--label-bg: #ffffff;
```

> **Note:** The print stylesheet always forces a solid white background regardless of this setting.

## Troubleshoot blank fields

Click `Toggle Debug` in the single-label preview panel. The debug table shows each extracted value and where it came from:

- `g_form`
- `DOM`
- `URL`
- `title`
- `visible text`
- `inferred`
- `manual`

ServiceNow often loads forms inside the `gsft_main` iframe. The extension uses `all_frames: true` in `manifest.json` so it can run inside that iframe and access the frame-local `g_form` object.

If a field is blank, type it into the form before printing. The extension is designed for manual correction because ServiceNow field names and layouts vary by instance.

## Edit field name mappings

Open `content.js` and edit `FIELD_MAPPINGS` near the top. Each field has:

- `gForm`: candidate names tried with `g_form.getDisplayValue`, `g_form.getValue`, etc.
- `labels`: visible labels used for DOM fallback extraction

## Verify the QR code

1. Generate a label with a known serial number (e.g. `25090027`)
2. Scan the QR code with a phone or scanner
3. Confirm the scan result is exactly the serial number — no other data is encoded

## File structure

| File | Purpose |
|------|---------|
| `manifest.json` | Extension config (Manifest V3) |
| `background.js` | Opens bulk page on icon click, proxies ServiceNow API calls with CSRF token |
| `bulk.html` | Bulk label page UI |
| `bulk.js` | Bulk mode logic (parallel fetch, render, print) |
| `bulk.css` | Bulk page + label print styles (3.9" × 2.4" landscape) |
| `content.js` | Single-label content script (runs on ServiceNow pages) |
| `label.css` | Single-label styles + print CSS |
| `gform-bridge.js` | Reads ServiceNow g_form from MAIN world |
| `qrcode.js` | Bundled QR code renderer (no external dependencies) |

## Author

Built by **Kevin Le** — IT Information Technology, Oakland, CA.

## Version history

| Version | Changes |
|---------|---------|
| 1.3.0 | Fast parallel fetch (no rounds), landscape labels (3.9"×2.4"), solid white print background, font sizing matched to Brother QL-820NWB output |
| 1.2.0 | Bulk mode, QR code, CSRF token deduplication |
| 1.0.0 | Initial release — single label mode |
