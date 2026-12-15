// Loader: game source is shipped gzip+base64 (game.js.gz.b64, source in game.src.js)
// because the GitHub connector pushes text with a size limit. Regenerate with tools/pack_game.py.
const b64 = await (await fetch('game.js.gz.b64')).text();
const bin = Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0));
const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'));
let code = await new Response(stream).text();
const base = new URL('.', location.href).href;
code = code.replaceAll("from './", "from '" + base).replaceAll('from "./', 'from "' + base);
await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
