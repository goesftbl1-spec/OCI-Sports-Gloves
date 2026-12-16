import fs from 'fs';
import path from 'path';

const root = process.cwd();
const distDir = path.join(root, 'dist');

for (const strayPath of [
  path.join(distDir, '_redirects'),
  path.join(root, 'public', '_redirects'),
  path.join(distDir, 'assets', 'aistudio', '.gitignore'),
]) {
  if (fs.existsSync(strayPath)) {
    fs.unlinkSync(strayPath);
  }
}

const wranglerConfigPath = path.join(root, 'wrangler.jsonc');
if (fs.existsSync(wranglerConfigPath) && fs.existsSync(distDir)) {
  const wranglerConfig = JSON.parse(fs.readFileSync(wranglerConfigPath, 'utf8'));
  wranglerConfig.assets = {
    ...(wranglerConfig.assets || {}),
    directory: '.',
  };
  fs.writeFileSync(
    path.join(distDir, 'wrangler.json'),
    JSON.stringify(wranglerConfig, null, 2) + '\n',
    'utf8'
  );
}

if (fs.existsSync(distDir)) {
  const assetsIgnorePath = path.join(distDir, '.assetsignore');
  const existing = fs.existsSync(assetsIgnorePath)
    ? fs.readFileSync(assetsIgnorePath, 'utf8')
    : '';
  const entries = new Set(
    existing
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  );
  entries.add('wrangler.json');
  entries.add('.dev.vars');
  entries.add('server.cjs');
  entries.add('server.cjs.map');
  fs.writeFileSync(assetsIgnorePath, [...entries, ''].join('\n'), 'utf8');
}
