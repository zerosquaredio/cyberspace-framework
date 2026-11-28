// Publish Lexicons to the project account, as com.atproto.lexicon.schema
// records keyed by their names.
//
// usage (in this directory, after npm install):
//   node publish.js <lexicon.json> [...]
//   node publish.js --check <lexicon.json> [...]   (only the checks)
//
// It asks for the account's handle and an app password, and never keeps
// them. Before writing, it checks each file is a valid Lexicon, that the
// handle is the project account, and that each Lexicon's DNS record
// (_lexicon.<its group, reversed>) names that account.
const fs = require('fs');
const dns = require('dns').promises;
const readline = require('readline');
const { lexiconDoc } = require('@atproto/lexicon');

// The project account (record_names.md, decision 3)
const ProjectDid = 'did:plc:pt2ljmqqyqktirjw5d74vikk';
const DefaultHandle = 'cnxlexicon.bsky.social';

function ask(question, hidden = false) {
    return new Promise(resolve => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
        if (hidden) {
            rl._writeToOutput = s => {
                if (s.startsWith(question)) {
                    rl.output.write(question);
                }
            };
        }
        rl.question(question, answer => {
            rl.close();
            if (hidden) {
                process.stdout.write('\n');
            }
            resolve(answer.trim());
        });
    });
}

async function json(res) {
    const body = await res.text();
    let parsed = null;
    try {
        parsed = JSON.parse(body);
    } catch (e) {
        // not JSON
    }
    if (!res.ok) {
        const why = parsed ? `${parsed.error || ''} ${parsed.message || ''}`.trim() : body.slice(0, 200);
        throw new Error(`${res.status} ${why}`);
    }
    return parsed;
}

// The DNS record a Lexicon's name is resolved through
function lexiconHost(nsid) {
    return '_lexicon.' + nsid.split('.').slice(0, -1).reverse().join('.');
}

// A name's TXT records, from this machine's resolver or, when that can't
// be reached, public ones
async function txtRecords(host) {
    const resolvers = [dns, new dns.Resolver()];
    resolvers[1].setServers(['1.1.1.1', '8.8.8.8']);
    for (const r of resolvers) {
        try {
            return (await r.resolveTxt(host)).map(parts => parts.join(''));
        } catch (e) {
            if (e.code === 'ENOTFOUND' || e.code === 'ENODATA') {
                return [];
            }
        }
    }
    return [];
}

async function main() {
    const checkOnly = process.argv[2] === '--check';
    const files = process.argv.slice(checkOnly ? 3 : 2);
    if (!files.length) {
        console.error('usage: node publish.js <lexicon.json> [...]');
        process.exit(2);
    }

    // the files first: nothing is sent unless every one is right
    const docs = [];
    for (const f of files) {
        const doc = JSON.parse(fs.readFileSync(f, 'utf8'));
        lexiconDoc.parse(doc);
        const host = lexiconHost(doc.id);
        const txt = await txtRecords(host);
        if (!txt.includes(`did=${ProjectDid}`)) {
            throw new Error(`${doc.id}: ${host} doesn't name the project account (did=${ProjectDid}); add that DNS record first`);
        }
        docs.push(doc);
        console.log(`checked  ${doc.id}`);
    }

    if (checkOnly) {
        return;
    }
    const handle = (await ask(`Handle [${DefaultHandle}]: `)) || DefaultHandle;
    const did = (await (await fetch(`https://${handle}/.well-known/atproto-did`)).text()).trim();
    if (did !== ProjectDid) {
        throw new Error(`${handle} is ${did}, not the project account (${ProjectDid})`);
    }
    const plc = await json(await fetch(`https://plc.directory/${did}`));
    const pds = (plc.service || []).find(s => s.id === '#atproto_pds').serviceEndpoint;
    const password = await ask('App password (not shown): ', true);

    const session = await json(
        await fetch(`${pds}/xrpc/com.atproto.server.createSession`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ identifier: did, password }),
        })
    );
    const auth = { authorization: `Bearer ${session.accessJwt}` };
    try {
        for (const doc of docs) {
            const out = await json(
                await fetch(`${pds}/xrpc/com.atproto.repo.putRecord`, {
                    method: 'POST',
                    headers: { ...auth, 'content-type': 'application/json' },
                    body: JSON.stringify({
                        repo: did,
                        collection: 'com.atproto.lexicon.schema',
                        rkey: doc.id,
                        record: { $type: 'com.atproto.lexicon.schema', ...doc },
                    }),
                })
            );
            console.log(`published ${doc.id}\n          ${out.uri}`);
        }
    } finally {
        await fetch(`${pds}/xrpc/com.atproto.server.deleteSession`, {
            method: 'POST',
            headers: { authorization: `Bearer ${session.refreshJwt}` },
        }).catch(() => {});
    }
}

main().catch(err => {
    console.error(`Not published: ${err.message}`);
    process.exit(1);
});
