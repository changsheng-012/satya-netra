// Package the local page without changing the source or requiring a bundler.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const page = read('index.html')
  .replace('<link rel="stylesheet" href="styles.css">', () => '<style>\n' + read('styles.css') + '\n</style>')
  .replace(/<script src="(src\/[a-z]+\.js)"><\/script>/g, (_, file) =>
    '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '\n</script>');
if (/<script src=|<link rel="stylesheet"/i.test(page))
  throw new Error('An external script or stylesheet was left behind.');
const out = path.join(root, 'dist');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'Satya_Netra_Demo.html'), page);
console.log('Created dist/Satya_Netra_Demo.html');
