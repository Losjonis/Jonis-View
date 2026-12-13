// Exports the 1024×1024 image to upload in the Discord Developer Portal as the "jonis_view" art asset.
const fs = require('node:fs/promises');
const sharp = require('sharp');
(async () => {
  const mark = (await fs.readFile('src/logo.svg', 'utf8')).replace(/<svg[^>]*>|<\/svg>/g, '');
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><rect width="256" height="256" rx="56" fill="#211b23"/><g fill="none" transform="translate(25 25) scale(1.609375)">${mark}</g></svg>`);
  await fs.mkdir('build/discord', { recursive: true });
  const target = 'build/discord/jonis_view.png';
  await sharp(svg, { density: 600 }).resize(1024, 1024).png().toFile(target);
  const { width, height } = await sharp(target).metadata();
  console.log(`${target}: ${width}x${height}`);
})().catch(error => { console.error(error); process.exitCode = 1; });
