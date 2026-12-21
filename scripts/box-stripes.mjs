// Builds print/box-stripes.html and dist PDF: two 57 mm tall stripes for the game box.
import QRCode from 'qrcode';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const url = 'https://hoer-mal-wer-da-donnert.clemensandritsch.workers.dev';
const qr = await QRCode.toString(url, { type: 'svg', margin: 4, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#0000' } });

const backdrop = `<svg class="bg" viewBox="0 0 720 190" preserveAspectRatio="xMidYMid slice">
<path d="M-100 190C140 150 440 -20 810 -60" stroke="#f7b629" stroke-width="70" fill="none"/>
<path d="M-110 235C170 200 473 40 832 -10" stroke="#e96428" stroke-width="48" fill="none"/>
<path d="M-45 265C152 190 490 215 744 70" stroke="#19839a" stroke-width="44" fill="none"/>
</svg>`;

const html = `<!doctype html><meta charset="utf-8"><title>Hör mal, wer da donnert! – Schachtelstreifen</title>
<style>
@page{size:A4 landscape;margin:0}
*{box-sizing:border-box}
body{margin:0;padding:30mm 0 0 28.5mm;width:297mm;height:210mm;overflow:hidden;color:#103956;font-family:Arial,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.s{position:relative;outline:.2mm dashed #a96b19;overflow:hidden;width:240mm;height:57mm;background:radial-gradient(ellipse at 50% 0,#fffaf0,#fbf0dc 70%);display:flex;flex-direction:column;align-items:center;justify-content:center}
.s+.s{margin-top:10mm}
.bg{position:absolute;inset:0;width:100%;height:100%;opacity:.85}
.s>*:not(.bg){position:relative}
h1{margin:0;font:italic 700 26.5pt/1.05 Georgia,'Times New Roman',serif;letter-spacing:-.055em;text-align:center}
.sub{margin:1.5mm 0 0;font:italic 700 14pt Georgia,'Times New Roman',serif;text-align:center}
.card{display:flex;flex-direction:column;align-items:center;gap:1.5mm}
.card svg{width:38mm;height:38mm;display:block;background:#fffaef}
.card small{font:6.5pt Arial,sans-serif;color:#103956;background:#fffaef;padding:.5mm 2mm;border-radius:1mm}
</style>
<section class="s">${backdrop}<h1>Hör mal, wer da donnert!</h1><p class="sub">Der Stoff, aus dem Musikgeschichte ist.</p></section>
<section class="s">${backdrop}<div class="card">${qr}<small>${url.replace('https://', '')}</small></div></section>`;

mkdirSync('print', { recursive: true });
writeFileSync('print/box-stripes.html', html);
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
execFileSync(edge, ['--headless', '--disable-gpu', '--no-pdf-header-footer',
  `--print-to-pdf=${resolve('print/box-stripes.pdf')}`, 'file:///' + resolve('print/box-stripes.html').replaceAll('\\', '/')]);
console.log('print/box-stripes.pdf');










