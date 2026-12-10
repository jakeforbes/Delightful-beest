// Turns a crash report's stack (minified: assets/index-AbC123.js:4438:14159) back into source
// files and lines, using the build's source maps.
//
//   node scripts/crash-stack.mjs report.txt      (or paste the report in: node scripts/crash-stack.mjs)
//
// The maps come from `npm run build` (dist/assets/*.js.map: made, but not loaded by players). Build
// the same commit as the report's "build:" line first, so the file names match: git checkout <build>
// && npm run build. A file name in the stack that isn't in dist/ means it's a different build.

import { readFileSync, existsSync } from 'node:fs';
import { SourceMapConsumer } from 'source-map-js';

const input = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : readFileSync(0, 'utf8');
const build = input.match(/^build: (\S+)/m)?.[1];
if (build) console.log(`(the report's build: ${build})\n`);

const maps = new Map();
const consumer = (file) => {
  if (!maps.has(file)) {
    const path = `dist/assets/${file}.map`;
    maps.set(file, existsSync(path) ? new SourceMapConsumer(JSON.parse(readFileSync(path, 'utf8'))) : null);
  }
  return maps.get(file);
};

const out = input.replace(/assets\/([\w.-]+\.js):(\d+):(\d+)/g, (whole, file, line, column) => {
  const map = consumer(file);
  if (!map) return `${whole} [no dist/assets/${file}.map: build the report's commit]`;
  const at = map.originalPositionFor({ line: Number(line), column: Number(column) - 1 });
  if (!at.source) return `${whole} [not in the map]`;
  return `${at.source.replace(/^(\.\.\/)+/, '')}:${at.line}:${at.column + 1}${at.name ? ` (${at.name})` : ''}`;
});
console.log(out);
