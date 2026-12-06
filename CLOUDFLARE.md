# Elly on Cloudflare

The checked-in deployment is **private synthetic staging only**. The repository's original Express and Mongoose application remains available in `api/`. The Worker serves the existing client, persists data in D1, and generates chat replies with Gemma 4 A4B through the Workers AI binding and AI Gateway. Prompts and responses have gateway logging disabled. Browser continuations use a signed capability, and the system prompt and retrieved passages are excluded from public responses. Admin authentication supports the original bcrypt password hashes and HS256 token format. Signup, retrieval, upsert and history operations require admin authentication. Clearing history additionally requires an explicit confirmed POST.

## Stage verification

Use Node 22. Install dependencies using `npm ci --prefix client` and `npm ci --prefix edge`. Run `npm run build --prefix client`, `node --test edge/*.test.mjs` and `python3 scripts/test-import.py`. Run `wrangler d1 migrations apply DB --remote` and deploy using Wrangler 4.161.0. Inject the staging-only JWT signing key and bearer gate through Wrangler secrets. Never place passwords, provider keys, tokens, database exports or private conversations in this repository. Staging serves only requests carrying its private bearer token, including static assets.

The staging database should contain an explicitly synthetic Elle knowledge profile and test-only bcrypt account. `scripts/staging-smoke.py` uses STAGING_KEY and FIXTURE_PASSWORD. It checks login, isolation, admin knowledge, real AI generation based on the fixture, private continuation and persistence. Staging intentionally performs no external Pinecone or OpenAI retrieval. Its text fixture cannot verify the production vector namespace.

## Production prerequisites and cutover

1. Establish legitimate operator access to the origin or its MongoDB/Pinecone providers. Inventory all real vhosts, services, writable Mongo databases/collections, indexes and vector namespaces. Identify other consumers before retiring any host. Record the active version, config and DNS privately. Identify all live writers.
2. Take a recoverable MongoDB dump with provider-native tooling and the originals of the Pinecone index/namespace, dimension, metric, record IDs, values and metadata. Verify backups. Preserve the production JWT signing key, embedding key and Pinecone credentials without logging them. Authenticated live sessions on the original hostname can retain the signing key. A different hostname requires login again.
3. Export each of the documented Mongo collections with `mongoexport --jsonFormat=canonical` as one document per line, named `users.jsonl`, `knowledgeprofiles.jsonl` and `chathistories.jsonl`. If the live inventory has another collection, ID type, or records too large for D1, extend the migration first. Generate private SQL with `python3 scripts/import-mongo.py <directory>`. Import only into a new empty production D1 after applying the schema. Export D1 to a private SQL file and run `python3 scripts/check-parity.py <source-directory> <D1-export.sql>`. Preserve BSON types and original IDs. Inspect actual scopes, record sizes and indexes before production.
4. Create a separate Cloudflare Worker, D1 and rate-limit namespace. Supply ENVIRONMENT=production, MODEL, GATEWAY, a daily cap, and the original JWT_SECRET, OPENAI_API_KEY, PINECONE_API_KEY, PINECONE_HOST and PINECONE_NAMESPACE. The allowed Pinecone host comes from the provider index description. Production queries use the existing Pinecone vectors and their original ada-002 embedding space. Profile edits build in fresh namespaces, leaving the old index intact. The staging shortcut is unavailable in production.
5. Keep any candidate with real records behind Cloudflare Access until verifying the actual Elle configuration, original account login, real grounded chat and continuation, permitted history and edit behavior against isolated copies. The production API needs a finite quota and matching per-IP rate limiter. Back up and fence all origin writers, reconcile any newer writes, and repeat record parity and index checks. Only then activate canonical and legacy web hosts, preserve unrelated DNS/email, verify HTTPS and browser behavior, and clear the fence on the chosen writer.
6. Keep the original deployment and login materials privately available. To roll back, fence Cloudflare writes and export the latest D1 and active vector namespace. Reconcile new/changed users, profiles and chats into the source-format store, verify identity and namespace parity, then restore DNS and origin services. Never roll back fresh data by merely changing DNS.

The current Moral Code book contact page links to the legacy Elly hostname.
Retain that hostname and test the book visitor flow. Do not edit the external
book website or infer additional Elly domains from its hosting provider.

### Imported identities and unowned chats

Legacy signup was public. Login authenticates an existing account without granting
administrative access. No imported account is enrolled in `admin_grants`
automatically. After the owner verifies each intended administrator by trusted
identity, insert only their specific ObjectId into `admin_grants.user_id`.
The application provides no HTTP route to grant that privilege. Without a grant,
a logged-in account cannot read knowledge/history, change the corpus or manage accounts.

Source chats have no trustworthy owner mapping. Every imported document is
marked as imported for parity. Imported chats remain private archives in D1,
excluded even from the ordinary administrative history and clear-history routes.
Do not fabricate a mapping from usernames, matching dates or possession of an old chat ID.
Only new chats have signed continuation capabilities. API views format BSON dates and
ObjectIds in their original wire form while the offline records preserve BSON types.
