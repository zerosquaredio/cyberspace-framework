// Load the Cyberspace Lexicons and check sample records against them.
// usage (in this directory, after npm install): npm run check
const fs = require('fs');
const path = require('path');
const { Lexicons, lexiconDoc, jsonToLex } = require('@atproto/lexicon');

const root = path.join(__dirname, '..', 'nexus');
const files = [];
const walk = d =>
    fs.readdirSync(d, { withFileTypes: true }).forEach(e =>
        e.isDirectory() ? walk(path.join(d, e.name)) : files.push(path.join(d, e.name))
    );
walk(root);

const lex = new Lexicons();
// minimal copies of the two com.atproto definitions referred to
lex.add({
    lexicon: 1,
    id: 'com.atproto.label.defs',
    defs: {
        selfLabels: {
            type: 'object',
            required: ['values'],
            properties: {
                values: { type: 'array', maxLength: 10, items: { type: 'ref', ref: '#selfLabel' } },
            },
        },
        selfLabel: {
            type: 'object',
            required: ['val'],
            properties: { val: { type: 'string', maxLength: 128 } },
        },
    },
});
lex.add({
    lexicon: 1,
    id: 'com.atproto.repo.strongRef',
    defs: {
        main: {
            type: 'object',
            required: ['uri', 'cid'],
            properties: {
                uri: { type: 'string', format: 'at-uri' },
                cid: { type: 'string', format: 'cid' },
            },
        },
    },
});

let failed = 0;
for (const f of files) {
    const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
    try {
        lexiconDoc.parse(doc);
        lex.add(doc);
        console.log('ok   ', doc.id);
    } catch (e) {
        failed++;
        console.log('FAIL ', doc.id, e.message.slice(0, 400));
    }
}

const N = 'nexus.cyberspace';
const sha = 'a'.repeat(64);
const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const cid = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const blob = { $type: 'blob', ref: { $link: cid }, mimeType: 'text/x-ansi', size: 1234 };
const now = new Date().toISOString();
const file = mediaType => ({ sha256: sha, size: 1234, mediaType });

const samples = [
    [`${N}.leaf.listing`, 'today', {
        $type: `${N}.leaf.listing`,
        name: 'Test BBS',
        endpoints: [
            { protocol: 'web', uri: 'https://test.hub.cyberspace.nexus/_enig/signin' },
            { protocol: 'ssh', uri: 'ssh://bbs.example.org:8889' },
        ],
        admission: { policy: ['open'], howToJoin: 'Just sign in.' },
        description: 'A board.',
        tags: ['ansi', 'retro'],
        rules: 'Be kind.',
        hours: { timezone: 'America/Los_Angeles', weekly: [{ days: ['mon', 'tue'], from: '09:00', to: '17:00' }], note: 'Mostly up' },
        sysop: did,
        rating: 'mature',
        labels: { $type: 'com.atproto.label.defs#selfLabels', values: [{ val: 'graphic-media' }, { val: 'nudity' }] },
        splash: file('text/x-ansi'),
        emblem: file('text/x-ansi'),
        createdAt: now,
    }],
    [`${N}.leaf.status`, 'today', { $type: `${N}.leaf.status`, state: 'maintenance', message: 'Back soon', until: now, updatedAt: now }],
    [`${N}.hub.observedStatus`, 'today', { $type: `${N}.hub.observedStatus`, subject: did, connected: true, since: now }],
    [`${N}.asset.item`, 'ANSI today', {
        $type: `${N}.asset.item`, name: 'MATRIX', description: { short: 'MATRIX: ANSI art from Test BBS' },
        kind: 'art', themes: [], versions: [{ form: 'ansi', file: file('text/x-ansi'), blob, made: 'hand' }],
        rating: 'general', licence: { id: 'custom', text: "Shown with the board's consent" },
        permissions: { use: 'anyone', copy: 'nobody', restyle: 'nobody', remix: 'nobody' }, credit: {}, createdAt: now,
    }],
    [`${N}.asset.item`, 'model (kind object)', {
        $type: `${N}.asset.item`, name: 'Teapot', description: { short: 'A teapot' }, kind: 'object', themes: ['kitchen'],
        versions: [
            { form: 'model', class: 'light', file: file('model/gltf-binary'), blob: { ...blob, mimeType: 'model/gltf-binary' } },
            { form: 'image', file: file('image/png'), blob: { ...blob, mimeType: 'image/png' } },
        ],
        rating: 'general', licence: { id: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
        permissions: { use: 'anyone', copy: 'nobody', restyle: 'nobody', remix: 'nobody' }, credit: { author: 'Someone' }, createdAt: now,
    }],
    [`${N}.asset.item`, 'program', {
        $type: `${N}.asset.item`, name: 'weather', description: { short: 'Weather' }, kind: 'program', themes: [],
        versions: [
            { form: 'program', file: file('application/wasm'), blob: { ...blob, mimeType: 'application/wasm' } },
            { form: 'source', name: 'weather.ts', file: file('text/plain'), blob: { ...blob, mimeType: 'text/plain' } },
            { form: 'source', name: 'json.ts', file: file('text/plain'), blob: { ...blob, mimeType: 'text/plain' } },
        ],
        rating: 'general', licence: { id: 'MIT' },
        permissions: { use: 'anyone', copy: 'anyone', restyle: 'nobody', remix: 'anyone' }, credit: { author: 'x' },
        manifest: { fetch: ['api.open-meteo.com', 'geocoding-api.open-meteo.com'], values: 'weather', build: { compiler: 'assemblyscript@0.28.20', entry: 'weather.ts', options: ['-O3', '--runtime', 'stub'] }, credit: [{ text: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' }] },
        createdAt: now,
    }],
    [`${N}.asset.item`, 'program with actions', {
        $type: `${N}.asset.item`, name: 'counter', description: { short: 'A counter people add to' }, kind: 'program', themes: [],
        versions: [
            { form: 'program', file: file('application/wasm'), blob: { ...blob, mimeType: 'application/wasm' } },
            { form: 'source', name: 'counter.ts', file: file('text/plain'), blob: { ...blob, mimeType: 'text/plain' } },
        ],
        rating: 'general', licence: { id: 'BSD-2-Clause' },
        permissions: { use: 'anyone', copy: 'anyone', restyle: 'nobody', remix: 'anyone' }, credit: { author: 'x' },
        manifest: { fetch: [], values: 'counter', actions: [
            { name: 'add', label: 'Add one', who: 'near', args: { amount: { kind: 'number', min: -100, max: 100 } } },
            { name: 'reset', label: 'Reset', who: 'near', confirm: 'Back to 0?' },
        ] },
        createdAt: now,
    }],
    [`${N}.world.object`, 'no interval (runs on actions)', {
        $type: `${N}.world.object`, title: 'Visitors',
        program: { sha256: sha, uri: `at://${did}/${N}.asset.item/${sha}` },
        input: { label: 'Visitors' }, look: { kind: 'badge' }, createdAt: now,
    }],
    [`${N}.asset.catalogue`, 'today', { $type: `${N}.asset.catalogue`, name: "Test BBS's art", items: [{ uri: `at://${did}/${N}.asset.item/${sha}`, cid }], createdAt: now }],
    [`${N}.world.object`, 'new look', {
        $type: `${N}.world.object`, title: 'Weather in Berlin',
        program: { sha256: sha, uri: `at://${did}/${N}.asset.item/${sha}` },
        input: { name: 'Berlin' }, interval: 600, look: { kind: 'badge' }, createdAt: now,
    }],
];
// ones that must fail
const bad = [
    [`${N}.world.object`, 'old look string', { ...samples[7][2], look: 'badge' }],
    [`${N}.world.object`, 'interval 30', { ...samples[7][2], interval: 30 }],
    [`${N}.leaf.listing`, 'name 81 graphemes', { ...samples[0][2], name: 'x'.repeat(81) }],
    [`${N}.asset.item`, 'no versions', { ...samples[3][2], versions: [] }],
    [`${N}.asset.item`, 'action with no who', { ...samples[6][2], manifest: { fetch: [], values: 'counter', actions: [{ name: 'add' }] } }],
];
for (const [id, what, rec] of samples) {
    try {
        lex.assertValidRecord(id, jsonToLex(rec));
        console.log('valid    ', id, '-', what);
    } catch (e) {
        failed++;
        console.log('INVALID  ', id, '-', what, ':', e.message);
    }
}
for (const [id, what, rec] of bad) {
    try {
        lex.assertValidRecord(id, jsonToLex(rec));
        failed++;
        console.log('WRONGLY OK', id, '-', what);
    } catch (e) {
        console.log('refused  ', id, '-', what, ':', e.message);
    }
}
process.exit(failed ? 1 : 0);
