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
more as long as playback is smooth. It favours playing more visible clips
before raising resolution one clip at a time. Hovered, focused and expanded
cards get priority. A clip that repeatedly stalls or drops frames can switch
to a smaller preview independently. The player waits a minute before trying
the higher resolution again, including on duplicate marquee cards.

To run the playback simulations with
Node.js 22.7 or newer, use `node --test tests/gallery-videos.test.mjs`.

Generate each preview from the original with FFmpeg from the repository root.
Keep the filename stem unique and use MP4 for both sizes, even for WebM inputs.
For 384px previews from sources above 24 fps, use the first command. For
lower frame rates, preserve the original frame timestamps as shown below.

```sh
ffmpeg -i static/images/showcase/reaper-monitor.mp4 -an -vf "fps=24,scale=384:360:force_original_aspect_ratio=increase,crop=384:360,setsar=1" -c:v libx264 -pix_fmt yuv420p -preset veryfast -crf 23 -movflags +faststart static/images/marquee/384/reaper-monitor.mp4
ffmpeg -i static/images/showcase/embergen-preview.mp4 -an -vf "fps=15,scale=256:240:force_original_aspect_ratio=increase,crop=256:240,setsar=1" -c:v libx264 -pix_fmt yuv420p -preset veryfast -crf 26 -movflags +faststart static/images/marquee/256/embergen-preview.mp4
```

For example, EmberGen already runs at 15 fps. Keeping the source time base
also preserves uneven frame spacing in clips such as Spall.

```sh
ffmpeg -i static/images/showcase/embergen-preview.mp4 -an -vf "scale=384:360:force_original_aspect_ratio=increase,crop=384:360,setsar=1" -fps_mode passthrough -enc_time_base demux -c:v libx264 -pix_fmt yuv420p -preset slow -threads 3 -crf 22 -movflags +faststart static/images/marquee/384/embergen-preview.mp4
```

The 384px previews use CRF 21 for Blick, 22 for EmberGen, 24 for GeoGen,
IlluGen and Spall, and 25 for MMT. LiquiGen uses CRF 23.15 with the following
additional options before the output path. These allocate more detail to two
short sequences and place a keyframe at the final cut. Recheck the frame
numbers and cut time if the source changes.

```sh
-x264-params "psy-rd=0.5:zones=33,42,b=1.3/80,87,b=1.65" -force_key_frames 5.333333
```

## Miscellaneous

We also use Bootstrap for styling, and the rest is done from scratch.
