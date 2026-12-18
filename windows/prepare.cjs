// Use the app icon and third-party notices already shipped with the desktop web build.
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const web = createRequire(path.resolve('frontend/package.json'));
const notices = 'build/win-app/Licenses';
fs.mkdirSync(notices, {recursive:true});
fs.copyFileSync('LICENSE', notices + '/Flumind.txt');
fs.copyFileSync('macos/KaushanScript-OFL.txt', notices + '/KaushanScript-OFL.txt');
fs.copyFileSync('frontend/node_modules/remixicon/License',notices + '/RemixIcon.txt');
const seen = new Set();
function copyLicense(name,resolver) {
    const file = resolver.resolve(name + '/package.json');
    if (seen.has(file)) return;
    seen.add(file);
    fs.copyFileSync(path.join(path.dirname(file),'LICENSE'),path.join(notices,name+'.txt'));
    for(const dep of Object.keys(require(file).dependencies||{})) copyLicense(dep,createRequire(file));
}
for(const dep of ['html2canvas','dagre']) copyLicense(dep,web);
const png = fs.readFileSync('frontend/icons/icon-192.png');
const size = png.readUInt32BE(16);
if(size>256 || png.readUInt32BE(20)!==size) throw Error('Expected a square icon up to 256px');
const ico = Buffer.alloc(22);
ico[2]=1; ico[4]=1; ico[6]=ico[7]=size; ico[10]=1; ico[12]=32;
ico.writeUInt32LE(png.length,14);
ico.writeUInt32LE(22,18);
fs.writeFileSync('build/Flumind.ico',Buffer.concat([ico,png]));
