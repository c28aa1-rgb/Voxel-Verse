import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import extract from 'extract-zip';

const run = promisify(execFile);
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const artifacts = JSON.parse(await fs.readFile(path.join(root, 'scripts/windows-runtime.json'), 'utf8'));
const cache = path.join(root, 'bridge-build/downloads');
const output = path.join(root, 'bridge-dist');
await fs.mkdir(cache, { recursive: true });

async function verified(file, artifact) {
  try {
    const bytes = await fs.readFile(file);
    return createHash(artifact.algorithm).update(bytes).digest(artifact.encoding) === artifact.digest;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

for (const artifact of artifacts) {
  const file = path.join(cache, artifact.filename);
  if (!await verified(file, artifact)) {
    console.log(`Downloading verified Windows ${artifact.name} ${artifact.version}…`);
    const temporary = `${file}.partial`;
    await run(process.platform === 'win32' ? 'curl.exe' : 'curl', [
      '--fail', '--location', '--silent', '--show-error', '--retry', '2',
      '--connect-timeout', '20', '--max-time', '180', '--output', temporary, artifact.url,
    ]);
    if (!await verified(temporary, artifact)) {
      await fs.rm(temporary, { force: true });
      throw new Error(`${artifact.name}: artifact checksum verification failed`);
    }
    await fs.rename(temporary, file);
  }
}
// Only generated outputs are replaced. Source files and virtual environments are untouched.
await fs.rm(output, { recursive: true, force: true });
const runtime = path.join(output, 'python');
const pythonArchive = artifacts.find(artifact => artifact.name === 'python');
const extraction = path.join(root, 'bridge-build/python-extract');
await fs.rm(extraction, { recursive: true, force: true });
await extract(path.join(cache, pythonArchive.filename), { dir: extraction });
await fs.cp(path.join(extraction, 'tools'), runtime, { recursive: true });
const packages = path.join(runtime, 'Lib/site-packages');
await fs.mkdir(packages, { recursive: true });
for (const artifact of artifacts.filter(item => item.name !== 'python')) {
  await extract(path.join(cache, artifact.filename), { dir: packages });
}
// Isolate the bundled interpreter from installed Python versions, PYTHONPATH and user packages.
await fs.writeFile(path.join(runtime, 'python311._pth'), '.\nLib\nDLLs\nLib/site-packages\nimport site\n');
await fs.copyFile(path.join(root, 'bridge.py'), path.join(output, 'bridge.py'));
await fs.copyFile(path.join(root, 'scripts/windows-runtime.json'), path.join(output, 'runtime-manifest.json'));
for (const relative of [
  'python/python.exe', 'python/python311.dll', 'python/vcruntime140.dll',
  'python/Lib/encodings/__init__.py', 'python/Lib/ssl.py',
  'python/Lib/site-packages/winsdk/system/__init__.py',
  'python/Lib/site-packages/websockets/asyncio/server.py', 'bridge.py',
]) {
  await fs.access(path.join(output, relative));
}
console.log('Bundled Windows Python and bridge. End users do not need Python installed.');
