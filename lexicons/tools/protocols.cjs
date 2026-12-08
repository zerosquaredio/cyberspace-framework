// Writes the protocol lexicons (build_versioned_interfaces.md step 2) into
// the vision repo's lexicons/nexus/cyberspace: leaf, board, node and space.
// usage (in tools/): node protocols.cjs ../nexus/cyberspace
// The drafts are made from here until they are published (then they only
// grow, by hand, as the rules in README.md say).
const fs = require('fs');
const path = require('path');
const root = process.argv[2];

const text = (graphemes, extra = {}) => ({ type: 'string', maxGraphemes: graphemes, maxLength: graphemes * 10, ...extra });
const str = (max, extra = {}) => ({ type: 'string', maxLength: max, ...extra });
const did = { type: 'string', format: 'did' };
const sha256 = { type: 'string', minLength: 64, maxLength: 64, description: 'A SHA-256, in lowercase hex.' };
const datetime = { type: 'string', format: 'datetime' };
const int = (extra = {}) => ({ type: 'integer', ...extra });
const bool = { type: 'boolean' };
const arr = (items, extra = {}) => ({ type: 'array', items, ...extra });
const ref = r => ({ type: 'ref', ref: r });
const obj = (properties, required = [], extra = {}) => ({
    type: 'object',
    ...(required.length ? { required } : {}),
    ...(extra.nullable ? { nullable: extra.nullable } : {}),
    ...(extra.description ? { description: extra.description } : {}),
    properties,
});
//  an object Lexicon can't describe further (its unknown is always an object)
const decimal = description => ({ type: 'unknown', description });
//  Lexicon has no type for a number with a fraction: such fields are left
//  out of the properties (objects take fields they don't name) and named
//  in the description
const decimals = names => ` Also ${names}: numbers with a fraction, which Lexicon has no type for.`;
const json = (schema, description) => ({ encoding: 'application/json', ...(description ? { description } : {}), schema });

function write(id, defs, description) {
    const parts = id.split('.');
    const file = path.join(root, ...parts.slice(2, -1), `${parts[parts.length - 1]}.json`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const doc = { lexicon: 1, id, ...(description ? { description } : {}), defs };
    fs.writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
    console.log('wrote', id);
}

// ── the door's parameters: which board, and which of its members
const door = (more = {}, moreRequired = []) => ({
    type: 'params',
    required: ['bbs', ...moreRequired],
    properties: {
        bbs: str(63, { description: "The board's name on the hub." }),
        did: { ...did, description: 'The member, by their AT account. Either this or user.' },
        user: text(64, { description: 'The member, by their name on the board, for one with no AT account. Either this or did.' }),
        ...more,
    },
});

// ── leaf: what every connected program has
write('nexus.cyberspace.leaf.getFile', {
    main: {
        type: 'query',
        description: 'A file the program offers, by its hash: a board\'s splash screen, emblem or a member\'s portrait; a node\'s file. Asked by the hub, through the tunnel.',
        parameters: { type: 'params', required: ['sha256'], properties: { sha256 } },
        output: { encoding: '*/*', description: 'The file, whose SHA-256 is the one asked for.' },
    },
});

// ── board
write('nexus.cyberspace.board.defs', {
    member: obj(
        {
            did: { ...did, description: 'Their AT account. Either this or user.' },
            user: text(64, { description: 'Their name on the board, for a member with no AT account (shown only where the hub takes such members). Either this or did.' }),
            name: text(64, { description: 'How the board shows them.' }),
            memberSince: datetime,
            online: { ...bool, description: 'Whether they are on the board now.' },
            assets: arr(ref('#assetClaim'), { maxLength: 8, description: 'What the board offers for them, a portrait for now; a claim the hub can\'t take is refused alone, in the answer\'s refused.' }),
        },
        ['name', 'memberSince', 'online'],
        { description: 'A member the board shows to the hub.' }
    ),
    assetClaim: obj(
        {
            slot: str(64, { knownValues: ['portrait'], description: 'What it is for. A slot the hub doesn\'t take is passed over.' }),
            available: str(32, { knownValues: ['always', 'on-leaf', 'in-space'], description: 'When the hub may show it. Default always.' }),
            versions: arr(ref('#assetVersion'), { minLength: 1, maxLength: 8 }),
            description: ref('#description'),
            credit: ref('#credit'),
        },
        ['slot', 'versions']
    ),
    assetVersion: obj(
        {
            sha256,
            size: int({ minimum: 1, description: 'In bytes.' }),
            form: str(32, { knownValues: ['ansi', 'image', 'icon'] }),
            mediaType: str(100),
        },
        ['sha256', 'size', 'form']
    ),
    description: obj({ short: text(200) }),
    credit: obj({ author: text(80), group: text(80) }),
    activeMember: obj({ did, activeAt: datetime }, ['did', 'activeAt'], { description: 'A member busy on the hub (its map or its room), to keep their board awake.' }),
    refusal: obj({ member: str(640), why: text(300) }, ['member', 'why']),
    mute: obj({ person: str(300), label: text(200) }, ['person', 'label']),
    chatPerson: obj({ did, label: text(200) }, ['did', 'label']),
}, 'Definitions the board protocol shares.');

write('nexus.cyberspace.board.reportPresence', {
    main: {
        type: 'procedure',
        description: "A board's members, as it shows them to the hub: sent each minute and as they come and go. Each report replaces the last. Authorised by the board's tunnel token.",
        input: json(obj(
            {
                bbs: str(63),
                signOn: { ...bool, description: "Whether the board takes the hub's sign-on." },
                members: arr(ref('nexus.cyberspace.board.defs#member'), { maxLength: 2000 }),
            },
            ['bbs', 'members']
        )),
        output: json(obj(
            {
                ok: bool,
                members: int({ minimum: 0, description: 'How many were taken.' }),
                active: arr(ref('nexus.cyberspace.board.defs#activeMember')),
                refused: arr(ref('nexus.cyberspace.board.defs#refusal'), { description: 'Members or claims refused, each alone.' }),
            },
            ['ok', 'members', 'active']
        )),
    },
});

write('nexus.cyberspace.board.signOn', {
    main: {
        type: 'procedure',
        description: "Who a sign-on ticket or session is for: someone signed in at the hub, coming to the board from it. Authorised by the board's tunnel token.",
        input: json(obj(
            {
                bbs: str(63),
                ticket: str(200, { description: 'A ticket the hub gave, once. Either this or session.' }),
                session: str(200, { description: 'A sign-on session, to sign the same browser in again. Either this or ticket.' }),
            },
            ['bbs']
        )),
        output: json(obj(
            {
                did,
                handle: str(253),
                portal: str(64, { description: 'The portal on the hub\'s map they came through, if any.' }),
            },
            ['did', 'handle'],
            { nullable: ['handle'] }
        )),
    },
});

write('nexus.cyberspace.board.getChatTicket', {
    main: {
        type: 'procedure',
        description: "A ticket for a member to join the hub's chat from the board's door.",
        parameters: door(),
        output: json(obj(
            {
                token: str(200),
                did,
                nick: str(64),
                label: text(200),
                room: str(100, { description: 'The room of the place they arrive in.' }),
                channels: arr(str(100), { description: 'The global channels they may join.' }),
                path: str(200, { description: "Where the chat's WebSocket is on the hub." }),
            },
            ['token', 'did', 'nick', 'label', 'room', 'channels', 'path']
        )),
    },
});

write('nexus.cyberspace.board.listChatPeople', {
    main: {
        type: 'query',
        description: "Who is in the hub's chat now, and how to show those asked about.",
        parameters: door({ label: arr(did, { maxLength: 50, description: 'Accounts to say how to show.' }) }),
        output: json(obj(
            {
                here: arr(ref('nexus.cyberspace.board.defs#chatPerson')),
                labels: { type: 'unknown', description: 'How to show each account asked about: an object from DID to text.' },
                muted: arr(did, { description: 'Those the member muted.' }),
            },
            ['here', 'labels', 'muted']
        )),
    },
});

write('nexus.cyberspace.board.listMutes', {
    main: {
        type: 'query',
        description: 'Whom the member muted, to unmute from inside the board.',
        parameters: door(),
        output: json(obj({ mutes: arr(ref('nexus.cyberspace.board.defs#mute')) }, ['mutes'])),
    },
});

write('nexus.cyberspace.board.mute', {
    main: {
        type: 'procedure',
        description: 'The member mutes or unmutes someone in the space.',
        parameters: door(),
        input: json(obj({ person: str(300, { description: "The live model's id for them." }), mute: { ...bool, description: 'False to unmute. Default true.' } }, ['person'])),
        output: json(obj({ ok: bool }, ['ok'])),
    },
});

write('nexus.cyberspace.board.report', {
    main: {
        type: 'procedure',
        description: "The member reports someone in the space to the hub's admins.",
        parameters: door(),
        input: json(obj({ person: str(300), note: text(1000, { description: 'What happened.' }) }, ['person', 'note'])),
        output: json(obj({ ok: bool }, ['ok'])),
    },
});

// ── node
write('nexus.cyberspace.node.defs', {
    file: obj(
        {
            path: str(512, { description: 'Where it is among the node\'s files.' }),
            sha256,
            size: int({ minimum: 0 }),
            type: str(100, { description: 'Its media type.' }),
            for: arr(did, { description: 'Whom it is for: its owner.' }),
        },
        ['path', 'sha256', 'size', 'type', 'for']
    ),
    site: obj(
        {
            name: str(40),
            kind: str(32, { knownValues: ['feed', 'picture'] }),
            url: { type: 'string', format: 'uri', maxLength: 600 },
            description: text(300),
            fetchedAt: datetime,
            problem: text(200),
            title: text(200),
            items: arr(ref('#siteItem'), { maxLength: 20 }),
            picture: ref('#picture'),
        },
        ['name', 'kind', 'url'],
        { nullable: ['fetchedAt', 'problem'] }
    ),
    picture: obj({ sha256, size: int({ minimum: 1 }), type: str(32, { knownValues: ['image/png', 'image/jpeg', 'image/webp'] }) }, ['sha256', 'size', 'type']),
    siteItem: obj({ title: text(200), link: { type: 'string', format: 'uri', maxLength: 600 }, date: datetime }, ['title'], { nullable: ['link', 'date'] }),
    account: obj(
        {
            service: str(32, { knownValues: ['dropbox'] }),
            access: str(32, { knownValues: ['folder', 'full'] }),
            state: str(32, { knownValues: ['ok', 'failing', 'withdrawn'] }),
            since: datetime,
            problem: text(200),
            syncedAt: datetime,
            files: int({ minimum: 0 }),
        },
        ['service', 'state'],
        { nullable: ['access', 'since', 'problem', 'syncedAt'] }
    ),
}, 'Definitions the node protocol shares.');

const nodeOut = (key, item, description) => ({
    main: {
        type: 'query',
        description,
        ...(key === 'files'
            ? { parameters: { type: 'params', properties: { max: str(200, { description: 'The most of each form the hub takes, in kilobytes: "image:N,text:N,ansi:N,model:N".' }) } } }
            : {}),
        output: json(obj(
            {
                node: str(63, { description: "The node's name on the hub." }),
                ...(key === 'files' ? { scannedAt: datetime, truncated: bool } : {}),
                [key]: arr(ref(`nexus.cyberspace.node.defs#${item}`)),
                ...(key !== 'files' ? { for: arr(did) } : {}),
            },
            [key],
            key === 'files' ? { nullable: ['scannedAt'] } : {}
        )),
    },
});
write('nexus.cyberspace.node.listFiles', nodeOut('files', 'file', "The node's files, as it offers them: each fetched by its hash (nexus.cyberspace.leaf.getFile). Asked by the hub, through the tunnel."));
write('nexus.cyberspace.node.listSites', nodeOut('sites', 'site', "The sites the node's owner lists: feeds and pictures, as the node last read them."));
write('nexus.cyberspace.node.listAccounts', nodeOut('accounts', 'account', "The owner's accounts the node reads files from, and how they are. Nothing of their sign-in."));

// ── space: the live model
const point = d => decimal(`${d} A point {x, y, z} in metres from the place's middle, x east, y up, z south.`);
write('nexus.cyberspace.space.defs', {
    entity: obj(
        {
            id: str(300),
            type: str(32, { knownValues: ['person', 'leaf', 'room', 'zone', 'object', 'thing'] }),
        },
        ['id', 'type'],
        { description: 'Anything in the model. Its type says which of the definitions below it also is; a type a view doesn\'t know is drawn as a plain entity.' }
    ),
    person: obj(
        {
            id: str(300),
            type: str(32, { const: 'person' }),
            label: text(200),
            did,
            kind: str(32, { knownValues: ['account', 'via', 'vouched'] }),
            picture: ref('#picture'),
        },
        ['id', 'type', 'label', 'kind'],
        { nullable: ['did', 'picture'] }
    ),
    leaf: obj(
        {
            id: str(300),
            type: str(32, { const: 'leaf' }),
            name: str(63),
            title: text(200),
            url: str(600),
            online: bool,
            terminal: str(600),
            emblem: ref('#emblem'),
            zone: str(300),
        },
        ['id', 'type', 'name', 'url', 'online'],
        { nullable: ['title', 'terminal', 'emblem'] }
    ),
    room: obj({ id: str(300), type: str(32, { const: 'room' }), name: str(100), title: text(200) }, ['id', 'type', 'name']),
    zone: obj(
        {
            id: str(300),
            type: str(32, { const: 'zone' }),
            name: str(100),
            title: text(200),
            description: text(2000),
            owner: str(63),
            open: bool,
            exits: arr(ref('#exit')),
            room: str(100),
            entry: bool,
            layout: decimal("Its size and where its doors, boards and portals are."),
            physics: decimal('How things move there: its mode and its numbers.'),
            gates: arr(decimal('A walk-through opening joined to another: its wall, its place along it, width and height in metres.')),
            portals: arr(ref('#portal')),
        },
        ['id', 'type', 'name', 'title', 'open', 'exits', 'room', 'entry'],
        { nullable: ['owner'] }
    ),
    object: obj(
        {
            id: str(300),
            type: str(32, { const: 'object' }),
            owner: str(63),
            title: text(200),
            kind: str(64),
            zone: str(300),
            near: str(300),
            at: point('Where a mob stands.'),
            facing: int({ minimum: 0, maximum: 360, description: 'The way a mob faces: degrees clockwise from north.' }),
            values: { type: 'unknown', description: 'Its values, as its type says.' },
            updatedAt: datetime,
            stale: bool,
            page: str(600),
        },
        ['id', 'type', 'owner', 'title', 'kind'],
        { nullable: ['zone', 'near', 'updatedAt'] }
    ),
    thing: obj(
        {
            id: str(300),
            type: str(32, { const: 'thing' }),
            zone: str(300),
            look: str(64),
            by: str(300),
            since: datetime,
            from: point('Where its flight began.'),
            at: point('Where it rests.'),
            flight: arr(decimal("A piece of its flight, evaluated with its zone's physics.")),
        },
        ['id', 'type', 'zone', 'look', 'since']
    ),
    presence: obj(
        {
            id: str(300),
            person: str(300),
            place: str(300),
            since: datetime,
            source: str(32, { knownValues: ['bbs', 'hub', 'chat', 'world'] }),
            near: str(300),
            at: point('Where they stand.'),
            from: point('Where they walked from, since since.'),
            flight: arr(decimal('In the air: a piece of the flight from since.')),
            facing: int({ minimum: 0, maximum: 360, description: 'Degrees clockwise from north.' }),
        },
        ['id', 'person', 'place', 'source'],
        { nullable: ['since', 'near', 'from', 'flight'], description: 'Someone somewhere.' + decimals('speed, in metres a second') }
    ),
    picture: obj({ url: str(600), width: int(), height: int(), credit: text(200), description: text(200) }, ['url', 'width', 'height']),
    emblem: obj({ url: str(600), width: int(), height: int(), label: text(200) }, ['url', 'width', 'height', 'label']),
    exit: obj({ name: str(40), to: str(300) }, ['name', 'to']),
    portal: obj({ name: str(64), title: text(200), description: text(2000), board: str(63), terminal: str(600), mud: str(600) }, ['name', 'title', 'board'], { nullable: ['terminal', 'mud'] }),
    group: obj({ id: str(300), place: str(300), members: arr(str(300)) }, ['id', 'place', 'members']),
    link: obj({ id: str(300), from: str(300), to: str(300), kind: str(64) }, ['id', 'from', 'to', 'kind']),
    where: obj({ zone: str(300), near: str(300) }, ['zone'], { nullable: ['near'] }),
    collections: obj(
        {
            entities: arr(ref('#entity')),
            presence: arr(ref('#presence')),
            groups: arr(ref('#group')),
            links: arr(ref('#link')),
        },
        []
    ),
    removed: obj({ entities: arr(str(300)), presence: arr(str(300)), groups: arr(str(300)), links: arr(str(300)) }, []),
}, "Definitions the live model's messages share. Its messages are JSON over a WebSocket, each with its $type; fields a view doesn't know are ignored.");

const message = (id, description, properties, required, nullable) =>
    write(id, { main: obj({ version: int({ const: 1, description: 'The live model\'s version.' }), seq: int({ minimum: 0 }), ...properties }, ['version', 'seq', ...required], { description, nullable }) });
const said = (id, description, properties = {}, required = [], nullable) =>
    write(id, { main: obj(properties, required, { description, nullable }) });

message('nexus.cyberspace.space.snapshot', 'The whole model, first on connecting.', {
    now: { ...datetime, description: "The hub's clock, so views draw walks and flights from the same moments." },
    you: str(300, { description: 'Their own person, shown or not.' }),
    entities: arr(ref('nexus.cyberspace.space.defs#entity')),
    presence: arr(ref('nexus.cyberspace.space.defs#presence')),
    groups: arr(ref('nexus.cyberspace.space.defs#group')),
    links: arr(ref('nexus.cyberspace.space.defs#link')),
}, ['now', 'entities', 'presence', 'groups', 'links'], ['you']);
message('nexus.cyberspace.space.change', 'What changed since the last message: what to put (new or changed, by id) and what to remove.', {
    now: datetime,
    put: ref('nexus.cyberspace.space.defs#collections'),
    remove: ref('nexus.cyberspace.space.defs#removed'),
}, ['now', 'put', 'remove']);
message('nexus.cyberspace.space.notice', 'A line for this viewer alone: why a move was refused, say.', { text: text(500) }, ['text']);
message('nexus.cyberspace.space.acted', "A line said in the place when someone used an object.", { object: str(300), by: str(300), text: text(500) }, ['object', 'by', 'text']);
message('nexus.cyberspace.space.moved', 'Someone (person) or a mob (object) went from one place to another.', {
    person: str(300),
    object: str(300),
    title: text(200),
    from: ref('nexus.cyberspace.space.defs#where'),
    to: ref('nexus.cyberspace.space.defs#where'),
    exit: str(64),
    moderated: { ...bool, description: "Moved by a moderator's hand." },
}, ['moderated'], ['from', 'to', 'exit']);

// what a viewer says
said('nexus.cyberspace.space.go', 'Go through a door or gate of the place one is in.', { exit: str(40) }, ['exit']);
said('nexus.cyberspace.space.approach', 'Walk up to someone or something, or (null) to the place\'s entrance.', { near: str(200) }, ['near'], ['near']);
said('nexus.cyberspace.space.walk', 'Walk to a point of the place.' + decimals('x and z, metres east and south of its middle, both required'));
said('nexus.cyberspace.space.head', 'Keep moving one way, scaled by speed.' + decimals('x, y and z, a vector up to 1 long east, up and south, all required'), {
    run: bool,
    facing: int({ minimum: 0, maximum: 360, description: 'The way one faces meanwhile (a view with a forward of its own: strafing, backing), degrees clockwise from north; without it, one faces the way one goes.' }),
});
said('nexus.cyberspace.space.face', 'Turn where one stands: to facing, or toward someone or something here (toward), one of the two.', {
    facing: int({ minimum: 0, maximum: 360, description: 'Degrees clockwise from north.' }),
    toward: str(200),
});
said('nexus.cyberspace.space.stop', 'Stop moving.');
said('nexus.cyberspace.space.jump', 'Jump, straight up or a way.' + decimals('x, y and z, east, up and south, all or none'));
said('nexus.cyberspace.space.use', 'Do one of an object\'s actions.', { object: str(300), action: str(64), args: { type: 'unknown', description: 'As the action asks.' } }, ['object', 'action']);
said('nexus.cyberspace.space.at', "Which board the hub's own page has open, to show them there.", { place: str(300) }, ['place'], ['place']);
