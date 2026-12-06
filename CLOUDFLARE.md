# Elly on Cloudflare

The Worker serves Elly’s original React client and its same-origin API.
Production uses D1 and Workers AI through the default AI Gateway. Gemma 4 A4B
gets the active profile’s instructions and up to five matching passages. The
index ranks every passage in the profile’s knowledge text using BM25. It builds
in memory without external lookups, embedding API keys or vector indexes.
Knowledge edits take effect on the next request. This replaces the old Pinecone
search. Original Pinecone vectors were not recovered.

Production allows 300 AI calls per UTC day with a per-client rate limit.
Worker observability is disabled and AI Gateway content collection is
disabled explicitly. Chat responses omit the system message and retrieval
passages. A new conversation stores user and assistant messages only. The app
does not persist prompts in application logs.

## Private source records

Never commit a Mongo export, profile text, password hash, conversation, signing
key, or verification question. Store source material in a private directory
outside the checkout. Verify each manifest count and BSON digest independently,
then check that serializing the canonical JSONL reproduces the original BSON.
Copy only `users` and `knowledgeprofiles` to production D1 using parameterized
inserts. Preserve each canonical document in `documents.doc`, its ObjectId in
`id` and set `imported=1`. Record field parity and hashes before opening the site.
The all-collection legacy import helper is only for isolated, offline restore
rehearsals. Do not load historical chats into application D1.

Original chats lack an owner mapping. They stay in the verified offline archive,
outside every Worker binding. Old chat IDs confer no access. New chats use
signed continuation capabilities. A valid original account hash allows login,
but public registration existed on the source: no administrator grants are
inferred. Verify each authorized administrator separately before creating a
specific row in `admin_grants`. There is no web route to grant that role.
Profile edits, signups, retrieval, history and confirmed clearing require
that role. New signing keys require a fresh login.

## Deployment

Use Node 22 and the Wrangler version locked in edge. Run `npm ci --prefix edge`,
`npm ci --prefix client`, `npm run build --prefix client`,
`npm run check --prefix edge`, and `python3 scripts/test-import.py`.
Keep synthetic staging on its existing separate database. The bearer-gated
candidate uses production D1. Supply candidate-only JWT_SECRET and STAGING_KEY
secrets and test real retrieval without logging probes or responses. Any test
conversation must be removed by its exact ID after verifying its test payload.
Deploy production from a clean verified merge using a distinct JWT_SECRET.
Production has no workers.dev URL. Production serves both
`elly.melbourneandrew.com` as a custom domain and `elly.melbournedev.com/*` as a Worker route. The legacy
A record keeps the retained Hetzner address and must be proxied for that route to apply. Restore that private DNS backup only
after fencing writes and reconciling changed data if a rollback is needed.
Once verified, remove the private candidate Worker to close the temporary
route to production D1. Its database belongs to production and is retained.

## Cutover and rollback

Re-read all source collection digests immediately before exposing the canonical
service and before moving legacy traffic. Fence writers or reconcile changes if
the source diverges. Keep the old host, Mongo source and offline archive for
rollback. To reverse after any Cloudflare writes, first fence new writes and
export D1 privately. Reconcile new chats, users and updated profiles by their
original identifiers and BSON types before changing routing. Do not discard
new writes by reverting DNS alone. Verify the embed/book contact-page flow
using the retained legacy hostname.

### Cloudflare Worker development

The app runs a TypeScript Worker with request-scoped Effect services for the D1 document store, signed sessions, chat and admin operations. The Vite client retains the original layout and keeps chat continuations in memory. The typed chat request decodes each reply before rendering it. Local retrieval stays inside the Worker. Preexisting imported chats remain unavailable through the chat and history APIs.

Run `npm ci --prefix edge && npm run check --prefix edge` for strict types, type-aware ESLint, Prettier and tests. `bash scripts/effect-source.sh` creates a local reference checkout of the official source that matches the pinned Effect version.
