# Song and clip files

The game plays these files itself, with no YouTube player. Songs play in the background, with only a small label and a stop button. Any file that is missing falls back to YouTube, which has to stay visible.

| Rune | File name | What to put in it | Length |
|---|---|---|---|
| A4 上和你 | `song-A4` | 想和你, chorus | about 33 s |
| A6 FB愛 | `clip-A6` | 「咁撚FIRM」 video | about 3 s |
| A6 FB愛 | `song-A6` | FB愛不完, chorus (plays after the shout) | about 23 s |
| B4 遲了悔改 | `song-B4` | 遲了悔改, chorus | about 29 s |
| B6 仙女座事故 | `song-B6` | 仙女座事故, chorus | about 24 s |
| C2 花遮 | `card-C2` | 花姐 video, played silently | about 4 s |
| C4 阿修攞 | `song-C4` | 阿修羅, chorus | about 24 s |
| C6 甕中之鱉 | `song-C6` | 甕中之鱉, chorus | about 20 s |
| C7 SIUUUUU | `clip-C7` | Siuuu video | about 6 s |
| D6 旋轉木馬 | `song-D6` | 旋轉木馬, chorus, starting where the YouTube video is at 0:56 so the rhythm game stays in time | about 27 s |

- Add the ending that matches the file: `.mp3`, `.m4a`, `.wav` or `.ogg` for sound, `.mp4` or `.webm` for video. For example `clip-C7.mp4`. MP3 and MP4 work on every phone.
- Trim each file to the part you want. The game plays it from the beginning, and fades out after 45 seconds.
- **To try them on this computer:** put them in `private-media/clips/`. That folder is never uploaded to GitHub.
- **To put them online:** in Supabase, open Storage, then `media`, create a folder called `clips`, and upload them there. Only signed-in members can load them.
- Use only files you bought, made, or have permission to share with your members. Files are not copied from YouTube.
