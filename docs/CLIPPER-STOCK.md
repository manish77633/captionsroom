# Clipper stock media

The editor bundles these reviewed assets in `frontend/public/clipper-stock`. Source credits and licence links are visible on the stock cards. Import stores a local copy with the user's Clipper media so the draft can open and export offline.

| Bundled asset | Source and licence | Adaptation |
| --- | --- | --- |
| Mma Legage waterfall | [Kbmotswagole on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Mma_Legage_Waterfall_video.webm), CC0 1.0 | H.264 video with audio removed and a still thumbnail |
| Rainbow over Murchison Falls | [BMKME on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:V8.webm), CC0 1.0 | Resized H.264 video with audio removed and a still thumbnail |
| Waterfall ambience | [Kbmotswagole on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Mma_Legage_Waterfall_video.webm), CC0 1.0 | Ambient audio extracted from the waterfall recording and encoded as MP3 |
| Pacific Northwest rain | [deadrobotmusic on Freesound](https://freesound.org/people/deadrobotmusic/sounds/549909/), CC0 1.0 | MP3 encoded from the source preview |
| Earth from Apollo 17 | [NASA/GSFC on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Earth_apollo17.jpg), US public domain | JPEG |

## Local 4K benchmark

Run the Clipper browser benchmark against the local frontend with a portrait source at least 65 seconds long. It adds two stock audio layers and a moving picture-in-picture B-roll, exports at 4K and 30 fps, and reports wall time, dimensions, duration, and file size.

```powershell
$env:PLAYWRIGHT_EXISTING_URL='http://localhost:3000'
$env:CLIPPER_BENCH_VIDEO='D:\path\to\portrait-fixture.mp4'
npm exec -w frontend -- playwright test tests/clipper-4k-benchmark.spec.ts --workers 1
```

The local comparison used a 65-second, 720 × 1280, 24 fps test-pattern source. Standard-quality output was 2160 × 3840 at 30 fps. On an i7-11700F and RTX 3050, export took 63.7 seconds before sequential overlay decoding and 36.1 seconds after. Both exports contained identical encoded video and audio streams. Wall time includes preparing the clip and muxing the browser download.
