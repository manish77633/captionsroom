// Hostinger loads the entry point with require(). Start the async ESM server
// through import() so its top-level database initialization can complete.
import('./src/server.ts').catch((error) => {
  console.error('Captionroom API startup failed:', error.message);
  process.exit(1);
});
