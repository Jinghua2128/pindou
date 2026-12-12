# PinDou walkthrough

The MP4 includes English and Simplified Chinese captions. The matching SRT is available separately. Both published files are served from `public/brand/walkthrough/`.

## Rebuild

Use a running PinDou studio, Chrome, the project's Playwright dependency, Python 3 with Pillow 11.3 and imageio-ffmpeg 0.6, and the macOS fonts Avenir Next and Hiragino Sans GB.

```sh
export FILM_WORK=/private/tmp/pindou-walkthrough
export DEMO_ORIGIN=http://127.0.0.1:3012
node docs/brand/walkthrough/record-studio.mjs
python3 docs/brand/walkthrough/render.py
```

The studio recorder opens isolated browser profiles, verifies the editing and file operations it records, and joins a shared table from a second profile. It writes raw clips, timing cues and a real exported frog pattern to `FILM_WORK`. On systems where Playwright's bundled FFmpeg cannot write VP8 WebM, set `PLAYWRIGHT_BROWSERS_PATH` to a directory containing the full FFmpeg binary at the path reported by Playwright for its FFmpeg revision.

The renderer uses the supplied checkout footage and cues in `source/`. It assembles H.264 video with burned-in captions, embeds chapter markers and decodes the entire MP4 before replacing the published files.

The checkout excerpt follows one public desktop order through the quantity change, Singapore address, Stripe sandbox payment and matching PinDou receipt. Two fused bead pieces total S$43.12 including S$4 delivery. All recipient and card details shown are test data.
