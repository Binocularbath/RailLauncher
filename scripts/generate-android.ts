import fs from 'node:fs';
import path from 'node:path';
import {DEFAULT_APPS, DEFAULT_LAUNCHER_CONFIG} from '../src/data/defaultApps';
import {generateAndroidProjectFiles} from '../src/utils/androidProjectGenerator';

const outDir = path.resolve(process.cwd(), 'android');
fs.rmSync(outDir, {recursive: true, force: true});

const files = generateAndroidProjectFiles(DEFAULT_LAUNCHER_CONFIG, DEFAULT_APPS);

for (const file of files) {
  // Root repository already provides its own workflow at .github/workflows/build-apk.yml
  if (file.path.startsWith('.github/')) continue;

  const targetPath = path.resolve(outDir, file.path);
  fs.mkdirSync(path.dirname(targetPath), {recursive: true});
  fs.writeFileSync(targetPath, file.content, 'utf8');
}

console.log(`Generated ${files.length} Android project files into ${outDir}`);
