import fs from 'node:fs';
import path from 'node:path';

const src = fs.readFileSync(process.argv[2] || 'bundle.md', 'utf8');
const re = /(?:^|\n)([A-Za-z0-9_./-]+\.(?:tsx|ts|css|json|html|toml|js|sql|mjs))\s*\n+```[a-z]*\n([\s\S]*?)\n```/g;
let m, count = 0;
while ((m = re.exec(src))) {
  const file = m[1].trim();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, m[2] + '\n');
  console.log('✓', file);
  count++;
}
const need = ['node_modules/', 'dist/', '.wrangler/', '*.local'];
let cur = fs.existsSync('.gitignore') ? fs.readFileSync('.gitignore', 'utf8') : '';
for (const n of need) if (!cur.includes(n)) cur += (cur && !cur.endsWith('\n') ? '\n' : '') + n + '\n';
fs.writeFileSync('.gitignore', cur);
if (!count) { console.error('Блоков не нашёл. bundle.md должен быть моим предыдущим сообщением целиком.'); process.exit(1); }
console.log(`\nГотово: ${count} файлов. Миграции Qwen (0001/0002) остались на месте.`);
