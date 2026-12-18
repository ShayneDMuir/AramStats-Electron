// Prints GitHub release notes for a version, taken from the CHANGELOG in main.js.
// Usage: node scripts/release-notes.js 1.0.8
// Exits with an error if main.js has no CHANGELOG entry for that version.

const fs = require('fs');
const path = require('path');

const version = process.argv[2];
if (!version) {
    console.error('Usage: node scripts/release-notes.js <version>');
    process.exit(1);
}

const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const escaped = version.replace(/\./g, '\\.');
const block = main.match(new RegExp(`'${escaped}':\\s*\\[([\\s\\S]*?)\\n\\s*\\],`));
if (!block) {
    console.error(`No CHANGELOG entry for ${version} in main.js — add one before releasing.`);
    process.exit(1);
}

// Each entry is a single-quoted JS string, possibly containing \' escapes
const notes = [...block[1].matchAll(/'((?:\\'|[^'])*)'/g)].map(m => m[1].replace(/\\'/g, "'"));
if (notes.length === 0) {
    console.error(`CHANGELOG entry for ${version} is empty.`);
    process.exit(1);
}

const installer = `ARAM-Stats-Setup-${version}.exe`;
console.log(`## What's New

${notes.map(n => `- ${n}`).join('\n')}

## Install

Download **${installer}** below and run it.

Already have ARAM Stats? It updates itself: the new version downloads in the background and installs the next time you quit the app.
`);
