# Database

MongoDB stores users, refresh sessions, projects, and processing records. Captionroom embeds video metadata, transcript summaries, and a bounded caption list inside the project so that a revision update can replace the editor state atomically. Personal templates are bounded within the user document. Render jobs hold an immutable caption snapshot and a result reference. Files live in R2.

- A unique user email index prevents duplicate accounts.
- Session expiry uses a TTL index. Authorization also checks the expiry directly.
- Project listing uses an owner, deletion state, and update-time index.
- A partial unique index allows one active job of each kind per project.
- Editor changes use an optimistic revision guard.
- Caption times are JavaScript seconds. SRT and VTT serialize milliseconds and ASS serializes centiseconds.

