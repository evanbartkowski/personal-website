import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';

// Raster search/share assets use the site's silver and blue space/star logo. This helper
// runs entirely offline and never needs the development server or credentials.
const root = resolve(import.meta.dirname, '..');
const brandDirectory = join(root, 'assets', 'brand');
await mkdir(brandDirectory, { recursive: true });
const logo = await readFile(join(root, 'favicon.svg'), 'utf8');
const logoURL = `data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}`;
const fontURL = name => readFile(join(root, 'assets', 'fonts', name)).then(buffer => `data:font/${name.endsWith('.woff2') ? 'woff2' : 'ttf'};base64,${buffer.toString('base64')}`);
const executablePath = process.env.CHROME_PATH || join(process.env.LOCALAPPDATA || '', 'ms-playwright/chromium-1243/chrome-win64/chrome.exe');
const browser = await chromium.launch({ ...(existsSync(executablePath) ? { executablePath } : { channel: 'chrome' }), headless: true });
const page = await browser.newPage({ deviceScaleFactor: 1 });
try {
  if(!process.argv.includes('--previews')) {
    await page.route('**/*', route => route.abort());
    const iconSizes = [
      ['logo-512.png', 512],
      ['android-chrome-192.png', 192],
      ['apple-touch-icon.png', 180],
      ['favicon-96.png', 96],
      ['favicon-48.png', 48],
      ['favicon-32.png', 32],
      ['favicon-16.png', 16],
    ];

    const pngBuffers = {};
    for (const [name, size] of iconSizes) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(`<!doctype html><html><head><style>html,body{margin:0;padding:0;width:100%;height:100%;background:transparent}img{display:block;width:100%;height:100%}</style></head><body><img src="${logoURL}" alt="Evan Bartkowski silver and blue stars and space logo"></body></html>`);
      await page.locator('img').evaluate(image => image.decode());
      const buffer = await page.screenshot({ path: join(brandDirectory, name), omitBackground: true });
      pngBuffers[size] = buffer;
    }

    // Package multi-resolution favicon.ico containing 16x16, 32x32, and 48x48 PNG frames
    const icoSizes = [16, 32, 48];
    const header = Buffer.alloc(6);
    header.writeUInt16LE(0, 0); // Reserved
    header.writeUInt16LE(1, 2); // ICO type
    header.writeUInt16LE(icoSizes.length, 4); // Number of images

    let currentOffset = 6 + (16 * icoSizes.length);
    const entries = [];
    const imageBuffers = [];

    for (const size of icoSizes) {
      const png = pngBuffers[size];
      imageBuffers.push(png);
      const entry = Buffer.alloc(16);
      entry.writeUInt8(size >= 256 ? 0 : size, 0);
      entry.writeUInt8(size >= 256 ? 0 : size, 1);
      entry.writeUInt8(0, 2); // Color palette
      entry.writeUInt8(0, 3); // Reserved
      entry.writeUInt16LE(1, 4); // Color planes
      entry.writeUInt16LE(32, 6); // Bits per pixel
      entry.writeUInt32LE(png.length, 8); // Image size in bytes
      entry.writeUInt32LE(currentOffset, 12); // Offset
      entries.push(entry);
      currentOffset += png.length;
    }

    const icoBuffer = Buffer.concat([header, ...entries, ...imageBuffers]);
    await writeFile(join(root, 'favicon.ico'), icoBuffer);
  }
  const [heading,body] = await Promise.all([fontURL('newsreader.woff2'),fontURL('space-grotesk.woff2')]);
  await page.setViewportSize({width:1200,height:630});
  for (const [name,art,title,subtitle] of [
    ['preview','summit','Evan<br>Bartkowski','Cybersecurity engineer & software developer'],
    ['projects','spiral','Software<br>& games','Projects by Evan Bartkowski'],
    ['experience','orbit','Experience<br>& skills','Evan Bartkowski · Cybersecurity engineering'],
    ['blog','veil','Field notes','Evan Bartkowski · Security & software'],
  ]) {
    const image=(await readFile(join(root,'assets','sky',art+'.webp'))).toString('base64');
    await page.setContent(`<style>
      @font-face{font-family:Newsreader;src:url(${heading})}
      @font-face{font-family:Space;src:url(${body})}
      body{margin:0;background:#050c1a url(data:image/webp;base64,${image}) center/cover;color:white}
      main{box-sizing:border-box;width:1200px;height:630px;padding:66px 75px;display:flex;flex-direction:column;
        justify-content:center;background:linear-gradient(90deg,#040818cf,#04081873 42%,transparent 72%)}
      h1{font:370 108px/.96 Newsreader;letter-spacing:-.025em;margin:45px 0 10px}
      p{font:500 24px Space;color:#dbe6ff;margin:0}
      small{font:500 16px Space;letter-spacing:.18em;color:#bbd5ff}
    </style><main><small>✦ &nbsp; EVANBARTKOWSKI.COM</small><h1>${title}</h1><p>${subtitle}</p></main>`);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:join(root,'assets','social-'+name+'.png')});
  }
  console.log('Generated four 1200 × 630 social previews.');
} finally {
  await browser.close();
}
