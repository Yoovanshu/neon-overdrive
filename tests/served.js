// Answers a made-up https address from the built file, so a test loads the game the way the real site serves it.
// (This headless browser sometimes loses saved settings across reloads of a local file.)
const fs = require('fs'), { fileURLToPath } = require('url');
const SITE = 'https://game.test/';
module.exports = async (page, url) => {
  if (!url.startsWith('file:')) return url;
  const body = fs.readFileSync(fileURLToPath(url));
  await page.route(SITE, (route) => route.fulfill({ body, contentType: 'text/html; charset=utf-8' }));
  return SITE;
};
