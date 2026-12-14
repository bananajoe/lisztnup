# Hör mal wer da donnert

*Stoff quer durch die Musikgeschichte*

Standalone phone web app for printed timeline cards. The upstream checkout is not required to run it.

From the app folder:

```powershell
npm ci
npm run dev
```

Open the local URL Vite prints. Scan a card or expand **Enter card code manually**, then tap **Play**. To test without a printed card, expand **About & print cards** and select **Try a sample card**. Check the answer on the physical card; the player does not show it. No Deezer sign-in is used. Internet and access to Deezer are required. The app resolves a short preview from the selected track’s ID and plays it in the browser; no recordings are bundled.

For phone testing, run `npm run build` and serve `dist` from an HTTPS static host you control. For manual code entry on a trusted local network, you can instead use `npm run dev -- --host` and open the Network URL on a phone on the same Wi-Fi. Phone cameras generally do not work on an HTTP LAN address; use HTTPS to test scanning. No phone app download is needed.

Upload the entire `dist` folder, including `assets`. Do not open `index.html` directly or preview it in Nextcloud; that can prevent the controls from loading. If a valid card is found but the player cannot reach Deezer, the site is running and the audio request is the part that failed.

The menu links to a 12-card sample sheet and the full 480-card deck (40 double-sided sheets, 80 PDF pages). The samples are also the first sheet of the full deck. Print on A4 at actual size (100%), double-sided, flipping on the long edge. Each card is 60 × 60 mm; cut using the QR-side outlines.

To regenerate the print-ready HTML and app index, run `npm run print:cards -- print 'C:\Software\LisztnUp\lisztnup\static\lisztnup.json'`. Print the two HTML files to PDF with backgrounds enabled and browser headers and footers disabled, save the PDFs under `public`, then rebuild. The catalog derives from [jacbz/lisztnup](https://github.com/jacbz/lisztnup) under its repository license. Before sharing the full deck, verify live preview availability and Deezer’s terms for the intended use. Signed-out playback on target phones has not yet been verified.
