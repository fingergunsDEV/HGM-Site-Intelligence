const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const nextDir = path.join(rootDir, '.next');
const publicDir = path.join(rootDir, 'public');

// Recursively copy directory
function copyDirSync(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

try {
  console.log('[prepare-dist] Creating deployment artifacts in dist/ ...');
  fs.mkdirSync(distDir, { recursive: true });

  // 1. Copy pre-rendered App Router index.html
  const serverIndexHtml = path.join(nextDir, 'server', 'app', 'index.html');
  if (fs.existsSync(serverIndexHtml)) {
    fs.copyFileSync(serverIndexHtml, path.join(distDir, 'index.html'));
    console.log('[prepare-dist] Copied server index.html to dist/index.html');
  }

  // 2. Copy static assets to dist/_next/static and dist/static
  const nextStaticDir = path.join(nextDir, 'static');
  if (fs.existsSync(nextStaticDir)) {
    const distNextStatic = path.join(distDir, '_next', 'static');
    copyDirSync(nextStaticDir, distNextStatic);
    copyDirSync(nextStaticDir, path.join(distDir, 'static'));
    console.log('[prepare-dist] Copied .next/static to dist/_next/static');
  }

  // 3. Copy public assets if any
  if (fs.existsSync(publicDir)) {
    copyDirSync(publicDir, distDir);
    console.log('[prepare-dist] Copied public assets to dist/');
  }

  // 3.1 Copy Python and Standalone files
  const pythonFiles = ['crawler.py', 'audit_engine.py', 'schema_generator.py', 'html_fixer.py', 'server.py', 'cli.py', 'requirements.txt', 'index.html', 'styles.css', 'app.js', 'link_graph.js'];
  for (const file of pythonFiles) {
    const src = path.join(rootDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(distDir, file));
    }
  }

  // 4. Ensure index.html exists in dist
  const distIndexHtml = path.join(distDir, 'index.html');
  if (!fs.existsSync(distIndexHtml)) {
    const defaultHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Site Intelligence Platform</title>
</head>
<body>
  <div id="__next"></div>
  <script>window.location.reload();</script>
</body>
</html>`;
    fs.writeFileSync(distIndexHtml, defaultHtml, 'utf8');
    console.log('[prepare-dist] Generated default index.html in dist/');
  }

  // 5. Mirror to build/ and out/ for uploaders looking for build or out
  const buildDir = path.join(rootDir, 'build');
  const outDir = path.join(rootDir, 'out');
  copyDirSync(distDir, buildDir);
  copyDirSync(distDir, outDir);

  console.log('[prepare-dist] Successfully prepared build artifacts in dist/, build/, and out/!');
} catch (err) {
  console.error('[prepare-dist] Error preparing artifacts:', err);
}
