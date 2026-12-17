# The Odin Programming Language Website

This is the repository for the official odin website: [https://odin-lang.org/](https://odin-lang.org/)

## How to Build

The website is built on [hugo](https://gohugo.io/). Follow the instructions for your preferred platform. 

Once installed, simply run `hugo serve`, which will launch the site at localhost and watch for any file changes.

## Homepage video previews

The homepage uses silent, centre-cropped previews of the videos referenced by
`showcase_video` and `game_video`. Showcase and Games normally use the originals.
All three pages can switch to the smaller previews when playback is struggling.
If a preview is missing, the original is available as a fallback.

When the browser reports 2G, Data Saver or reduced data, only posters load.
On slower or unknown devices, the player starts with fewer videos and adds
more as long as playback is smooth. To run the playback simulations with
Node.js 22.7 or newer, use `node --test tests/gallery-videos.test.mjs`.

When adding or replacing a clip, run these commands from the repository root
with FFmpeg, substituting the source path and keeping its filename stem unique.
Both outputs are MP4, even for WebM inputs.

```sh
ffmpeg -i static/images/showcase/embergen-preview.mp4 -an -vf "fps=24,scale=384:360:force_original_aspect_ratio=increase,crop=384:360,setsar=1" -c:v libx264 -pix_fmt yuv420p -preset veryfast -crf 23 -movflags +faststart static/images/marquee/384/embergen-preview.mp4
ffmpeg -i static/images/showcase/embergen-preview.mp4 -an -vf "fps=15,scale=256:240:force_original_aspect_ratio=increase,crop=256:240,setsar=1" -c:v libx264 -pix_fmt yuv420p -preset veryfast -crf 26 -movflags +faststart static/images/marquee/256/embergen-preview.mp4
```

## Miscellaneous

We also use Bootstrap for styling, and the rest is done from scratch.
