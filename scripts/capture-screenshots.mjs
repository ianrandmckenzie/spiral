import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'docs');
const outputDir = path.join(projectRoot, 'screenshots');
const port = 4173;
const baseUrl = `http://127.0.0.1:${port}`;

const captures = [
  { device: 'phone', viewportWidth: 360, viewportHeight: 640, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  { device: 'tablet-7', viewportWidth: 960, viewportHeight: 540, deviceScaleFactor: 2 },
  { device: 'tablet-10', viewportWidth: 1280, viewportHeight: 720, deviceScaleFactor: 2 },
  { device: 'chromebook', viewportWidth: 960, viewportHeight: 540, deviceScaleFactor: 2 },
];

const variants = [
  {
    slug: 'sidebar-on-2',
    query: {
      tutorial: 'off',
      disableTooltips: 'true',
      disableSidebar: 'false',
      spiralCoeff: '2',
      dotSize: '1',
      primeSize: '1.5',
      maxN: '15000',
    },
  },
  {
    slug: 'sidebar-off-2',
    query: {
      tutorial: 'off',
      disableTooltips: 'true',
      disableSidebar: 'true',
      spiralCoeff: '2',
      dotSize: '1',
      primeSize: '1.5',
      maxN: '15000',
    },
  },
  {
    slug: 'sidebar-off-4',
    query: {
      tutorial: 'off',
      disableTooltips: 'true',
      disableSidebar: 'true',
      spiralCoeff: '4',
      dotSize: '1',
      primeSize: '1.5',
      maxN: '15000',
    },
  },
  {
    slug: 'sidebar-off-6',
    query: {
      tutorial: 'off',
      disableTooltips: 'true',
      disableSidebar: 'true',
      spiralCoeff: '6',
      dotSize: '1',
      primeSize: '1.5',
      maxN: '15000',
    },
  },
  {
    slug: 'sidebar-off-8',
    query: {
      tutorial: 'off',
      disableTooltips: 'true',
      disableSidebar: 'true',
      spiralCoeff: '8',
      dotSize: '1',
      primeSize: '1.5',
      maxN: '15000',
    },
  },
];

function mimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  switch (ext) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.js':
      return 'text/javascript; charset=utf-8';
    case '.css':
      return 'text/css; charset=utf-8';
    case '.json':
      return 'application/json; charset=utf-8';
    case '.svg':
      return 'image/svg+xml';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webmanifest':
      return 'application/manifest+json; charset=utf-8';
    default:
      return 'application/octet-stream';
  }
}

async function startStaticServer(rootDir, listeningPort) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', baseUrl);
      const requestPath = decodeURIComponent(url.pathname);
      const normalizedPath = requestPath === '/' ? '/index.html' : requestPath;
      const filePath = path.normalize(path.join(rootDir, normalizedPath));

      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let assetPath = filePath;
      try {
        await access(assetPath);
      } catch {
        assetPath = path.join(rootDir, 'index.html');
      }

      const content = await readFile(assetPath);
      res.writeHead(200, { 'Content-Type': mimeType(assetPath) });
      res.end(content);
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(String(error));
    }
  });

  await new Promise((resolve) => {
    server.listen(listeningPort, '127.0.0.1', resolve);
  });

  return server;
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      cwd: projectRoot,
      shell: process.platform === 'win32',
      ...options,
    });

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(' ')} exited with code ${code}`));
      }
    });
  });
}

async function ensureBuilt() {
  await runCommand('npm', ['run', 'build']);
}

async function disableMotion(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation-duration: 0s !important;
        animation-delay: 0s !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0s !important;
        transition-delay: 0s !important;
      }
    `,
  });

  const toggleIds = ['clusterToggle', 'rotationToggle'];
  for (const toggleId of toggleIds) {
    const isActive = await page.evaluate((id) => {
      const element = document.getElementById(id);
      return Boolean(element && element.classList.contains('active'));
    }, toggleId);

    if (!isActive) {
      continue;
    }

    await page.evaluate((id) => {
      document.getElementById(id)?.click();
    }, toggleId);
    await page.waitForTimeout(300);
  }

  await page.waitForTimeout(1200);
}

function buildCaptureUrl(query) {
  const params = new URLSearchParams(query);
  return `${baseUrl}/?${params.toString()}`;
}

async function captureScreenshots() {
  await ensureBuilt();

  const server = await startStaticServer(distDir, port);
  const browser = await chromium.launch({ headless: true });

  try {
    for (const variant of variants) {
      for (const capture of captures) {
        const screenshotPath = path.join(outputDir, capture.device, `${capture.device}-${variant.slug}.png`);
        await mkdir(path.dirname(screenshotPath), { recursive: true });

        const context = await browser.newContext({
          viewport: { width: capture.viewportWidth, height: capture.viewportHeight },
          deviceScaleFactor: capture.deviceScaleFactor,
          isMobile: capture.isMobile ?? false,
          hasTouch: capture.hasTouch ?? false,
        });

        const page = await context.newPage();

        try {
          await page.goto(buildCaptureUrl(variant.query), { waitUntil: 'networkidle' });
          await page.waitForFunction(() => window.__screenshotPresetReady === true);
          await disableMotion(page);
          await page.screenshot({ path: screenshotPath, type: 'png' });
          console.log(`Captured ${capture.device}/${capture.device}-${variant.slug}.png`);
        } finally {
          await page.close();
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

captureScreenshots().catch((error) => {
  console.error(error);
  process.exit(1);
});
