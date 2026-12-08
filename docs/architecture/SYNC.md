# Synchronization

Firebase Authentication owns identity, Firestore stores shared records, and Room serves local repository reads where implemented. Firestore also keeps its own SDK cache. Existing repositories mix snapshot listeners, one-shot reads and cache-backed flows. Cache completeness differs by screen and account.

The target is a per-account, authorized cache with observable loading, stale and denied states. Room must preserve valid cached data across supported migrations. Session lifecycle and attendance writes require a trusted online decision. ATT-18 addresses synchronization and repository boundaries, ATT-19 addresses authentication state, and ATT-27 addresses offline academic access.
