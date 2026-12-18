import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ALLOWED_PATTERNS: readonly RegExp[] = [
  /^index\.html$/,
  /^_headers$/,
  /^favicon\.svg$/,
  /^assets\/[a-zA-Z0-9._-]+\.(js|css|woff2?|svg)$/,
  /^packs\/(easy|medium|hard)-\d{2}\.v\d+\.[a-f0-9]{10}\.json$/
];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function main(): void {
  const distDir = resolve('dist');
  const files = walk(distDir);
  const violations: string[] = [];
  let totalBytes = 0;

  for (const file of files) {
    const rel = relative(distDir, file).replace(/\\/g, '/');
    totalBytes += statSync(file).size;
    if (!ALLOWED_PATTERNS.some((re) => re.test(rel))) {
      violations.push(rel);
    }
  }

  console.log(
    JSON.stringify(
      { ok: violations.length === 0, fileCount: files.length, totalKiB: Number((totalBytes / 1024).toFixed(1)), violations },
      null,
      2
    )
  );
  if (violations.length > 0) {
    console.error('Disallowed files in dist/:', violations);
    process.exitCode = 1;
  }
}

main();
