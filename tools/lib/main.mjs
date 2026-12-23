import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Is this module (its import.meta.url) the script that node was started with? (Compared as files: a path with a space in it or a link to it is the same file, and `file://${argv[1]}` is not.) */
export function isMain(url) {
  try { return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(url)); } catch { return false; }
}
