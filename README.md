# ThreadStudio

ThreadStudio is a browser-based editor for creating fictional social media posts, quote posts, and reply threads for creative projects.

## Getting started

Serve this directory with a static website host, or keep all of the files together and open `index.html` in a modern browser. No server-side processing, user account, build step, or API key is required.

## Features

- Live post preview and PNG export
- Random display names, usernames, and engagement metrics
- Profile photos and up to four post attachments, with a 200 MiB limit per attachment
- Images, animated GIFs and browser-decodable video (MP4, WebM or MOV); single-media and collage layouts
- Video player controls, full-post animated GIF and video exports
- Reply threads, light and dark themes, and saved projects
- Local project storage and portable JSON backups

One download button automatically chooses PNG for static posts, GIF for animated image attachments, and MP4 for video attachments (WebM when MP4 recording is not supported). A video takes priority when both video and animated images appear in the post. GIFs preserve the source animation timing and loop silently for up to 15 seconds. Videos export for up to five minutes, with source audio when supported. Keep the tab visible while recording. Actual file signatures are inspected to handle mislabeled GIFs. No uploaded media or soundtrack is sent to a service.

Animated GIF export uses a browser or local GIF decoder and adaptive-palette encoder. Animated WebP and APNG require browser animation-decoder support. Very large GIF dimensions, lengthy exports, multiple videos, and large backups can require significant time and device memory. Browser-supported video decoding and recording formats vary by operating system and browser.

Saved projects are stored on the current browser/device unless you export a backup. For very large projects, local saving is recommended because JSON backup size can exceed browser memory limits.

## Tests

Run `node tests/codecs.test.js` and `node tests/app.test.js` from the project directory. The tests exercise the GIF codec and application logic with simulated browser controls; manual real-browser export testing is still needed.

## Third-party software

The PNG renderer uses html2canvas, distributed under the MIT license in `LICENSE-html2canvas.txt`. The license applies to html2canvas, not automatically to the rest of ThreadStudio.

## Usage

ThreadStudio is intended for fictional, creative, and illustrative mockups. It is independent and is not affiliated with X or Twitter.
