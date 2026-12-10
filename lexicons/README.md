# Cyberspace Lexicons

The schemas of the records the Cyberspace Framework publishes on AT Protocol,
and the permission sets boards and hubs ask for. They are dedicated to the
public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
(SPDX: `CC0-1.0`), so anyone may write software that reads or writes them.

**Status: published** (2026-12-04) to the project account,
`did:plc:pt2ljmqqyqktirjw5d74vikk`, with each group's DNS record in place.
They are now permanent: change them only as the rules below allow. The hub
and the boards use them since the switch on 5 December 2026
([record_names.md](https://github.com/zerosquaredio/nexus-lounge/blob/master/docs/development/record_names.md)
§4, stage 3); `nexus.cyberspace.dev.*` stays for development.

| Lexicon | What it is | Published by |
|---|---|---|
| `nexus.cyberspace.leaf.listing` | A BBS's listing (record key `self`) | the BBS |
| `nexus.cyberspace.leaf.status` | Its status as its sysop declares it (`self`) | the BBS |
| `nexus.cyberspace.leaf.manifest` | What it needs a hub to set up by default: every file of its rooms, objects, art and looks, by hash, served by the BBS itself (`self`; draft) | the BBS |
| `nexus.cyberspace.hub.observedStatus` | Whether a hub sees a BBS connected (key: the BBS's DID) | a hub |
| `nexus.cyberspace.asset.item` | An asset: art, a model, a program (key: the SHA-256 of its first file) | a BBS |
| `nexus.cyberspace.asset.catalogue` | An account's assets, in order (`self`) | a BBS |
| `nexus.cyberspace.world.object` | A live object (key: its name) | a BBS |
| `nexus.cyberspace.world.place` | A room, which a hub may host as a place (key: the room's id) | a BBS |
| `nexus.cyberspace.defs` | Definitions the others share | |
| `nexus.cyberspace.authBoard` | The permission set a BBS's account asks for | |
| `nexus.cyberspace.authHub` | The permission set a hub's account asks for | |

### The protocols (drafts, not yet published)

The calls and messages between a hub and the programs that connect to it,
as the hub's manifest (`/.well-known/cyberspace`) names them
([build_versioned_interfaces.md](https://github.com/zerosquaredio/nexus-lounge/blob/master/docs/development/build_versioned_interfaces.md)).
Drafts until they are published (its step 6): until then they may still
change. The hub keeps a copy for its tests, which check its real calls and
messages against them (its `scripts/sync_lexicons.sh`).

| Lexicons | What they are |
|---|---|
| `nexus.cyberspace.leaf.getFile` | A file a board or node offers, by its hash, asked for by the hub |
| `nexus.cyberspace.board.*` | A board's calls: `reportPresence`, `signOn`, and its door's `getChatTicket`, `listChatPeople`, `listMutes`, `mute`, `report`; `defs` |
| `nexus.cyberspace.node.*` | A node's lists, asked for by the hub: `listFiles`, `listSites`, `listAccounts`; `defs` |
| `nexus.cyberspace.space.*` | The live model's messages: from the hub `snapshot`, `change`, `notice`, `acted`, `moved`, `commands`, `editing`, `edited`, `building` (someone's build mode); from a view `go`, `approach`, `walk`, `head`, `stop`, `jump`, `use`, `at`, `build` (a command as typed) and `edit` (the edit API, since `space` 1.1: a structured edit, as every view and tool builds); `defs` |

Two things Lexicon can't say, written in the descriptions instead: a
number with a fraction (the live model's positions, speeds and headings,
in metres; Lexicon has only whole numbers, and its `unknown` is always an
object), and an object keyed by its own data (`listChatPeople`'s
`labels`). The live model's entities are told apart by their `type`
rather than `$type`, so each is checked as `defs#entity` and then as the
definition its type names.

## Rules for changing them

Once published, a Lexicon can only grow
([Lexicon spec](https://atproto.com/specs/lexicon)):

- New fields must be optional.
- Fields can't be removed, renamed, made required or change type.
- Limits (`maxLength`, `maxGraphemes`, `minimum`, …) can't be added,
  removed or changed.
- Anything else needs a new name.

So a schema holds only what is built and used. Fields the specs plan but
nothing writes yet are left out, to be added as optional fields when they
are built. Lists of words use `knownValues`, so new words can be added; a
reader treats a word it doesn't know sensibly (an unknown rating as the
strictest it knows).

Limits count graphemes (`maxGraphemes`, what a person sees as one
character), with `maxLength` in bytes at ten times that, as Bluesky's own
schemas do. The hub and the fork count code points, which is never more
than graphemes, so text they cut to fit always fits.

A permission set can gain record types after it is published: boards and
hubs pick them up within a day, without connecting again. Record types are
only added to a set while they're in use, never taken out.

## Checking them

```
cd tools
npm install
npm run check
```

This loads every schema with AT Protocol's own library
(`@atproto/lexicon`), then checks sample records shaped like what the board
software and the hub write, and some that must be refused. Run it after
any change. It's a development tool only: the hub and the board software
don't depend on it.

## Publishing them

```
cd tools
npm install
node publish.js --check <lexicon.json> ...   # the checks only
node publish.js <lexicon.json> ...
```

It checks each file is a valid Lexicon and that its DNS record
(`_lexicon.<its group, reversed>`, such as `_lexicon.leaf.cyberspace.nexus`)
names the project account, `did:plc:pt2ljmqqyqktirjw5d74vikk`. Then it asks
for the account's handle and an **app password** (made in the Bluesky app
under Settings → Privacy and security → App passwords; delete it after),
checks the handle is the project account, and writes each Lexicon as a
`com.atproto.lexicon.schema` record keyed by its name. Publishing a
Lexicon again replaces it, which is how a permission set grows.

`trial/` holds the permission set for the trial of permission sets
(record_names.md, stage 0), under the development names.
