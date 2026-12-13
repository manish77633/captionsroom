# Database

MongoDB stores users, refresh sessions, projects, and processing records. Captionroom embeds video metadata, transcript summaries, and a bounded caption list inside the project so that a revision update can replace the editor state atomically. Personal templates are bounded within the user document. Render jobs hold an immutable caption snapshot and a result reference. Files live in R2.

- A unique user email index prevents duplicate accounts.
- Session expiry uses a TTL index. Authorization also checks the expiry directly.
- Project listing uses an owner, deletion state, and update-time index.
- A partial unique index allows one active job of each kind per project.
- Editor changes use an optimistic revision guard.
- Caption times are JavaScript seconds. SRT and VTT serialize milliseconds and ASS serializes centiseconds.

## Storage measurement (2026-12-13)

The cluster used 10,636,153 bytes across application databases, based on MongoDB's `dataSize + indexSize` metrics. The local account preview database used 923,892 bytes including indexes. It contained 31,045 bytes of project documents, 10,333 bytes of sessions, 4,706 bytes of users, 3,488 bytes of processing records and 1,872 bytes of audit records. Four captioned drafts across the app's two databases ranged from approximately 11 to 14 KB per project.

Atlas Free includes 512 MB for BSON documents and indexes. With about 501 MB free, budgeting 20–50 KB per additionally retained project, including job records and index growth, projects out to roughly 10,000–25,000 projects. At 100 retained projects per day, that would be approximately 100–250 days. Long transcripts, cloud export snapshots and growth in the other databases can shorten this estimate. Local originals use browser IndexedDB and local MP4 exports use backend disk. Cloud media lives in R2. [Atlas storage limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/)

