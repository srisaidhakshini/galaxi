You are a senior motion designer and creative technologist. Make a finished 20-second startup
launch film for a real product called Galaxi, as an MP4 video file with a voiceover and music.
Work fully autonomously: do not ask me questions, make good decisions, and show me the result.
The film must look like a launch video from a top startup: confident, fast, clean and premium,
with the warmth of a tiny handmade world.

## Environment (important)
- I am on Windows. Use PowerShell-compatible commands only. No bash, no brew, no `say`.
  Use `python` or `py`, `npm`, `git`, and Windows paths.
- Run this from the Galaxi repo, `D:\Project\galaxi`. Do all work in a new folder,
  `.local\launch-film\` (git already ignores `.local`). Only the finished files go in `promo\`.
- Everything else in the repo is read-only: do not edit app source, `docs\`, `.local\promo\` or
  `promo\galaxi-promo-60s.*` (an earlier film). Do not commit or push.
- Never open, copy or show `.local\city.sqlite`, `.env.local`, or my real projects and chats.
  Do not run `npm run dev`, `npm start` or anything on port 4310: that is my real village.
- Check Node 24.x and Python 3.10+ are installed. If something is missing, stop and tell me the
  exact winget command to install it.

## The product (use only these facts, never invent numbers, quotes or features)
Galaxi is a playful 3D village for your Codex projects. Tagline: "A little world for your big ideas."
- Each Codex chat gets its own persistent cottage around a shared fountain square. The house grows
  with the recorded prompt count, up to 20 prompts. Later prompts keep the same home.
- Small builders in yellow hard hats walk, carry, place and hammer to illustrate observed activity.
- Select a house to see that chat: Chat, Activity, Changes, Checks (commands and exit codes) and
  History (the 20 most recent recorded turns).
- You can keep prompting in Codex and only watch, or send a separate task from Galaxi. Then a lead
  and up to two workers at a time run in isolated worktrees, your checks run, and nothing is applied
  to your original checkout until you choose "Apply verified result".
- It works through a Windows companion on your own computer. Browser access is view-only by
  default, expires, and can be revoked. It needs Git and an eligible Codex account.
- Live at https://galaxi.dhakshini.studio
- Do NOT claim or imply: that construction measures how finished the code is; instant real-time
  updates (recorded activity can lag); macOS, Linux or mobile apps; that Galaxi is made or endorsed
  by OpenAI. Do not show OpenAI, Codex or ChatGPT logos. The word "Codex" in text is fine.
- No fake metrics, user counts, testimonials or awards.

## Assets: the real product only
1. Existing images, for reference: `docs\images\village-overview.png`, `connection-setup.png`,
   `chat-panel.png`, `checks-panel.png`, `history-panel.png`. They are too small for a 1080p film
   (the panels are 430 px wide), so capture fresh footage instead of enlarging them.
2. Build and serve a separate copy of the app. It needs no backend, because the recorder answers
   every `/api` call with sample data:
   `npx vite build --outDir .local/launch-film/app --emptyOutDir`
   `npx vite preview --outDir .local/launch-film/app --host 127.0.0.1 --port 4331 --strictPort`
   Run the preview in the background, and stop only that process when you finish.
3. `.local\promo\record.ts` is a working recorder from the earlier film. Copy it to
   `.local\launch-film\capture\record.ts` and adapt the copy. (Fix its relative type import.) Keep:
   - the sample project "Willow Studio" with four chats: "Improve accessibility", "Build the
     dashboard", "Polish the navigation", "Add a reading list";
   - the controlled clock, which makes every captured frame exactly 1/30 s apart;
   - the `hero` CSS, which shows the 3D village full-screen without app controls;
   - the growth cue, which adds prompts one at a time so the real house really grows.
   Remove its captions, tags, cursor and overlays: all type is made in Remotion.
   If the file is missing, write a new recorder with Playwright, Edge and routed sample data, using
   `scripts\live-panels-qa.ts` as the model.
4. Capture each village shot twice, framed for each format, at device scale 2:
   landscape viewport 1440x810 and portrait viewport 810x1440. Never crop one from the other.
   Shots, each 0.5 s longer than its use in the film:
   - `village-orbit`: the whole square with builders at work, slow orbit, no labels.
   - `house-grow`: one house growing from 1 to 20 prompts, with its real label.
   - `builder-close`: a builder placing material and hammering at a cottage, face or side visible.
   - `door-push`: a straight push towards a cottage door.
   - `village-end`: a calm, high view of the square with clean space for the end lockup.
   Try one frame per second first and check the framing, then capture every frame. Capture at most
   two shots at a time, so the frames stay reliable.
5. Capture the panels separately as sharp stills (element screenshots at device scale 3, panel
   width about 500): Chat, Activity, Changes, Checks with "Completed · Exit 0", History, the task
   box with a typed task, a succeeded task's checks, and "Apply verified result…" with its
   confirmation. Frame out anything irrelevant: file paths, "Reconnecting", "Level 1".
6. Save it all in `.local\launch-film\assets`, and list every file with a one-line description of
   what it shows before you animate anything.
7. Crop, mask, tilt and animate the REAL footage and panels. Never redraw or imagine app UI, never
   rebuild a house or builder as a lookalike, never use AI-generated images.
8. The logo is the teal tile with the white city icon, plus the lowercase "galaxi" wordmark. There
   is no logo file, so take it exactly from the app: the `city` path in `src\Icon.tsx`, and the
   `.brand` and `.brand-icon` rules in effect (`src\food-weather.css` loads last and wins). Compare
   your version with a close-up capture of the real sidebar logo. Do not design a new one.
9. The builders are the brand characters. Give them the spotlight in at least three beats. Their
   movement comes only from the real scene: do not fake a wave or a dance.

## Story (120 BPM, 10 bars, so every cut lands on a half-second; something new every beat group)
1. 0.0-2.5s HOOK. Huge kinetic type, words slamming in on the beat: "YOUR CODING AGENT IS BUSY."
   "BUSY" in the terracotta accent. Behind it, abstract chat and terminal windows pile up, drawn in
   code as simple line art (no real product's UI, no readable fake logs). Must work sound off.
2. 2.5-5.0s PROBLEM. "DOING WHAT, EXACTLY?" The pile freezes and is crossed out with one fast
   stroke. On the 5.0 beat a gabled-roof shape wipes up across the frame, and the real village is
   inside it.
3. 5.0-8.0s REVEAL. `village-orbit` full-screen, pushing in: sunlight, fountain, builders at work.
   The logo tile drops in on a spring and the "galaxi" wordmark settles beside it.
   Line: "A village for your Codex chats."
4. 8.0-11.0s GROW. `house-grow`: the house steps up in size on each beat, with a small overshoot
   from the camera, not from distorting the house. Cut to `builder-close` at 10.0, with the hammer
   landing on the beat. Captions: "One chat. One house." then "It grows as you prompt."
5. 11.0-14.5s INSIDE. `door-push` moves through the cottage door, and the door shape becomes the
   mask for the real panels. Then a fast stack, a new one on each beat: Chat, Activity, Changes,
   Checks, History. Hold Checks one extra beat and push in on "Completed · Exit 0".
   Captions: "The chat", "The changes", "The checks".
6. 14.5-17.0s CONTROL. The typed task slides in, the passed checks snap on top of it, then
   "Apply verified result…" lands big on the final beat. Captions: "Send a task", "Your checks
   run", "You decide what lands". This is a shortened sequence, so do not show elapsed times.
7. 17.0-20.0s END CARD. `village-end`, with the camera settling over the square. Tile and wordmark
   lockup, the line "A little world for your big ideas.", under it galaxi.dhakshini.studio and a
   small "Windows companion · Runs on your computer". Smaller still, but readable: "Requires Git and
   an eligible Codex account. Shown with sample data." Everything is in place by 18.5 s, and the
   last second holds clean and still.
Transitions: push-ins, whip pans, masked wipes (roof, door, window) and match cuts.
No crossfade dissolves.

## Voiceover (generate with Python, no paid services, no API keys)
Exactly this, spoken calmly and confidently, young and warm, not salesy. One clip per line,
placed at the start times shown:
  0.2s  "Your coding agent is busy."
  2.7s  "Doing what, exactly?"
  5.2s  "Meet Galaxi, a village for your Codex chats."
  8.2s  "Every chat gets a house that grows."
  11.2s "Step inside for the chat, the changes and the checks."
  14.7s "And you decide what lands."
  17.2s "Galaxi, a little world for your big ideas."
- Use the `edge-tts` Python package (free, no key, needs internet): `pip install edge-tts`, voice
  `en-IN-NeerjaNeural` (or `en-IN-PrabhatNeural`). Generate each line as its own mp3. Send it only
  the seven lines above.
- "Galaxi" must sound like "galaxy". If it does not, spell it "Galaxy" in the text sent to the voice
  only, never on screen.
- Fallback if that fails: `pip install pyttsx3` with the best installed Windows (SAPI5) voice.
- Trim silence from both ends, then measure each clip. If one is longer than its slot, speed it up
  with ffmpeg `atempo` (max 1.15x). Decode mp3 with the ffmpeg bundled in Remotion:
  `npx remotion ffmpeg ...`. If that build lacks a filter you need, `pip install imageio-ffmpeg`.
- Show the message on screen as bold kinetic type that matches the voice timing. Where the captions
  above differ from the spoken line, use the captions: never show two texts at once.

## Music and sound (all generated by Python, no downloads)
- `pip install numpy`. Synthesize an original 20-second track at exactly 120 BPM, 44.1 kHz stereo:
  punchy kick, snappy clap, tight hats, a rubbery bass hook, a bright wooden pluck or marimba
  arpeggio over C - G - Am - F, a riser into the reveal at 5.0s, and a big lift at the end card.
  Modern, optimistic, product-launch energy with a handmade feel. No generic soft synth pads.
- Beats 1 and 2 are tense and sparse, with ticking keyboard clicks. The full groove arrives with the
  village at 5.0s.
- SFX also in code, on measured beats: a low hit on the hook, a pen stroke on the cross-out, whooshes
  on every slide, a wooden knock for each growth step, a hammer tap synced to the builder, a door
  creak or latch at 11.0s, a chime on "Exit 0", a solid stamp on "Apply verified result…".
- Mix with sidechain ducking: music drops about 8 dB under the voice. Master to about -14 LUFS
  (measure it, for example with `pip install pyloudnorm`) with a soft limiter, no clipping. Save
  `audio\mix.wav`, copy it to Remotion's `public\` folder, and use that single file in the video.

## Look and feel
- Font: Trebuchet MS Bold for display and Regular for captions. It is the app's own brand font and is
  installed on Windows, so use it as a local font. Check in a still that it really rendered and did
  not fall back. Set display type huge and tight (letter-spacing about -0.04em).
- Colors, from the app: ink #244C50, deep teal #17403F, brand teal #287772, logo tile #36817A,
  cream #FFFCF5, sage background #F2F5EF. ONE accent: terracotta #D67F5B. Green #3F7A5C only for
  passing checks. The village footage brings its own greens and roof reds: do not regrade it.
  No other palette, and no purple.
- Hook and problem on deep teal, then the sunlit village. That dark-to-bright cut is the big moment.
- Type over footage must be easy to read: use calm areas of the frame, or solid deep teal or cream
  shapes behind it. No blurry gradient bars.
- Banned: space, planets, stars or galaxies (the name is a village, not outer space), a centered
  title on a gradient, everything fading in, corner labels, borders around the frame, glow on UI,
  generic particle bursts, stock icons, emoji, clip-art, fake code rain, robots.
- Panels are big and confident, with depth: tilt, parallax, overlap, push-in, soft shadows. Crop to
  the part that matters: a full panel is unreadable on a phone. Every 2 to 4 seconds the visual idea
  changes.
- It must read on a phone-sized screen with the sound off.

## Build
- Use Remotion (React) in a new project at `.local\launch-film\film`: `npx create-video@latest`
  (blank TypeScript). If it stops because it is inside a git repo, set the project up by hand with
  npm. Do not add Remotion to the Galaxi `package.json`.
- Set up two compositions from one shared timeline: `Launch16x9` (1920x1080) and `Launch9x16`
  (1080x1920), 30 fps to match the captured footage, 600 frames (20.0 seconds). Each uses its own
  footage and its own layout. Portrait is not a crop. In 9:16, keep text out of the top 12% and
  bottom 18%, where social apps put their controls.
- Everything is deterministic: animate with `useCurrentFrame()` and `spring()`, no CSS transitions,
  no timers, no randomness except a seeded generator. Play footage as image sequences or with
  `<OffthreadVideo>`, and never slow it below 1x.
- Put the audio in with `<Audio src={staticFile('mix.wav')} />`.
- Keep the code tidy: one file per beat, a `brand.ts` for colors and fonts, a `beats.ts` with the
  beat grid and line start times.

## Quality loop (do this before you show me anything)
1. Render a still every 0.5 s of both formats (`npx remotion still ...`) and build contact sheets
   with Python (Pillow). LOOK at them with the image viewer. Also check the frames on each side of
   every cut, and view a few 9:16 stills at 360 px wide.
2. Score 1 to 10 each: hook in the first 2 s, readable at phone size, motion quality, variety,
   brand accuracy (real village, real panels, real logo), sound sync, polish. List the three worst
   problems and fix them. Repeat until every score is 8 or higher. Score honestly.
3. Check every on-screen word against the product facts above, and check that no real project, chat,
   file path or username appears in any frame.
4. Then render the final files.

## Output and checks
- `promo\galaxi-launch-16x9.mp4` and `promo\galaxi-launch-9x16.mp4`: H.264, yuv420p, CRF 16 or
  better, AAC 192 kbps, exactly 20 seconds (within 0.2 s), with the voiceover and music audible.
- Verify both with `npx remotion ffprobe` (duration, video and audio streams) and tell me the result.
- Also save `promo\launch-contact-sheet.png`, `promo\launch-voiceover-script.txt` and
  `promo\launch-shotlist.md`.
- Final message: the file paths, the scores, what you would improve with another pass.
