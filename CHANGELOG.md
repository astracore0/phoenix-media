# Changelog

Every version and what is new in it. Newest first.

**Version names:** `2.10.38` is a stable release. `2.10.38-beta.1`, `2.10.38-alpha.1` and `2.10.38-experiment.1` are early builds. They are published on GitHub as pre-releases and the app only offers them if you pick that channel in Settings > App info > Updates.

## 2.25.44 (app)
- Glass look for the Pro Engine pill, all drop-downs (the closed button and the open list, including native selects) and the big round play button and the play / pause pop.

## 2.25.43 (app)
- The video sheet (hold a video) with the Convert menu now has the same glass look as the player menus; its Play button follows the accent colour.

## 2.25.42 (app)
- Glass look for the portrait player buttons (play, previous, next, settings, fullscreen) and for the Convert options.

## 2.25.41 (app)
- New: convert a video into a copy this phone plays smoothly (H.264, 8-bit). Open a video's details sheet (hold a video) or Settings > Player: pick frame rate (keep / 30 / 24 fps, frames are dropped evenly), size (keep / 1080p / 720p / 480p), quality (small / balanced / best) and whether to bake in the current brightness, contrast and saturation.
- The details sheet first checks this phone: codec, 10-bit, frame rate, and whether the phone decodes it in hardware.
- Progress is in Tasks; the finished copy has a play button and is listed under Settings > Storage > Converted videos (Clear removes them). The original file is never changed.
- Portrait player: back to the classic controls. The seek bar sits at the bottom of the picture, play / previous / next are right under it, settings and fullscreen on the right, all aligned.
- Limits: uses the phone's hardware encoder, so a video the phone cannot decode at all cannot be converted either. Only the first audio track is kept and subtitles are not copied.

## 2.25.40 (app)
- Settings > Storage: the storage locations card no longer breaks when the app answers with incomplete data.
- The web package version now follows the app version (it was stuck at 2.10.23); the release script keeps them in step.
- New: `docs/NATIVE-SHIM.md` explains how the web player talks to the native player, and `tests/shim.test.js` checks it with a fake native bridge.

## 2.25.39 (app)
- Play / pause pop animation now appears exactly in the middle of the picture, on the play button (it was drifting to the lower right).
- Leftover orange and blue tints from the old theme (settings chips, selected rows, badges, toasts, knobs, episode highlight) now follow the chosen accent colour.
- Portrait: the Chapters button under the player had nothing behind it (it never opened). It now opens the chapters panel, and hides when the video has no chapters.
- Removed two dead pieces of old code (old video info popup, old playlist view stubs).

## 2.25.38 (app)
- Fixed a broken animation rule in the base CSS (the auto-close bar on toasts) that could swallow the rule after it.
- Theme colour swatches fit inside the card (the last one ran off the edge).
- Clear history button is easier to tap; player icon buttons now have names for screen readers.

## 2.25.37 (app)
- Fullscreen: Chapters now opens in the same spot and size as Settings, and both slide in the same way.
- Portrait: menus slide up from the bottom like a sheet; the dim behind them is darker.
- Menus respect "reduce motion". Checked every player button: all respond.

## 2.25.36 (app)
- Portrait: Settings, Episodes and Chapters menus open as a full-width bottom sheet instead of being squeezed inside the small player.
- Portrait: the pause info no longer covers the play button, seek bar and chapter label. It stays in fullscreen only.
- Fullscreen: page margins and padding can no longer push the player layer aside.

## 2.25.35 (app)
- Fullscreen: the player is now pinned to the screen. The pause info, menus and skip buttons could sit shifted down and sideways.
- Settings > Subtitles: long option rows wrap instead of being cut off; unavailable options are easier to read.
- Bigger tap targets for option pills and small buttons; theme colours on one row; the "next chapter / next episode" setting text is up to date.

## 2.25.34 (app)
- Fullscreen: the top-right button is now smart. It says "Skip Opening" / "Skip Ending" when there is one, otherwise "Next chapter" (jumps to the next chapter), and hides when neither applies. Hold it to hide it. The separate Skip pill at the bottom right is gone. Next episode stays in the bottom row.
- Portrait player: strip under the picture is Cast, Speed, Chapters (only when the video has chapters) and Mute. Lock now exists only in fullscreen.

## 2.25.33 (app)
- Portrait player: removed the Episodes button (the episode list is already right below). The strip under the picture now has Cast, Speed, PiP and Mute.

## 2.25.32 (app)
- Fullscreen menus are glass panels again (light blur, tinted, readable).
- Portrait player: only play/pause (centre), seek bar, settings, lock and fullscreen sit on the picture. Episodes, Cast, Speed and Mute moved to a strip under it. Previous / Next stay as the cards below.

## 2.25.31 (app)
- Fullscreen menus (Video, Audio & Subtitles, Episodes) no longer use the heavy blur; they are now clear dark panels. Chapter list text is brighter.
- Fullscreen episode list: rows say "Episode N" with the S01E01 chip on the thumbnail.

## 2.25.30 (app)
- Home library cards are now wide (2 per row): season chip and NEW star on the thumbnail, watched/total pill at the bottom right, title below.
- Episode lists (series overview and the player queue) are now rows: small thumbnail with the episode chip, "Episode N", size and progress.

## 2.25.29 (app)
- Fullscreen: the video now always fills the whole screen (it was shifted down and sideways, cutting the picture).
- Landscape (not fullscreen): the bottom tabs move to a left side rail, content is centred, and Open Files / Add Subtitle become side icons.
- Library cards are smaller (3 per row on phones): season chip (S01) on the thumbnail, a NEW star icon, and watched/total below. Episode cards in a series use the same style.

## 2.25.28 (app)
- Home: the "720p / 0%" chips are hidden when nothing is playing; "Clear History" is hidden when there is no history.
- Series overview: episode cards say "Episode 1" instead of repeating the series name; shorter top area.

## 2.25.27 (app)
- Tasks page: section titles (Running, Paused...) no longer sit in a box; long titles wrap to two lines; info text is no longer cut off; with three buttons they move to their own row under the card; queued tasks show "in line" with no empty bar; page is centred in landscape.

## 2.25.26 (app)
- Fullscreen: leaving fullscreen now returns the screen to portrait (it no longer stays stuck in landscape).
- Fullscreen: Chapters button in the top row (with chapter marks on the seek bar and the chapter name above it), and a Skip Opening / Next chapter button in the bottom right. The old web buttons are hidden there.
- Fullscreen: top buttons shrink to icons only when the screen is too narrow, so nothing collides. Previous / next episode sit beside play in the bottom row.
- UI size (Settings > Player) now also resizes the fullscreen bar.
- Pause info (series, title, watched / video info) is plain text at the bottom left, only while paused with the controls hidden.
- Settings home: one blended glass list instead of loose rows. Smaller floating resume button.

## 2.25.25 (app)
- Fixed the build error in 2.25.24 (layout listener signature in the fullscreen bar). Same changes as 2.25.24.

## 2.25.24 (app)
- Files: folders open at once from the last saved list ("Updated 3 min ago"), then the phone looks for new files in the background and redraws only if something changed. First visit shows a loading spinner. Tap the "Updated" chip to refresh.
- App info page reworked: logo header with version and build, details list, update box, a "Live performance" dropdown (the live graph now runs only while it is open and on screen, saving battery), licences and support.
- Fullscreen bar: the title no longer runs under the Video / Audio buttons, the quality text is short, the top title is hidden while paused (the pause info at the bottom-left shows series, title and video info), bottom icons are a little larger.
- Previous / Next episode buttons are back in the portrait player too.

## 2.25.23 (app)
- Fixed the black video: the page background had become solid (2.25.19) and covered the native picture. In the app the page is transparent again.
- Fixed the fullscreen bug where a small player showed inside a landscape page: the app no longer falls back to CSS rotation while the screen turns.
- Previous / Next episode buttons are back in the fullscreen bar, next to play/pause.
- New Settings > Changelogs page with every version (tap a version to open it).

## 2.25.22 (app)
- Fullscreen is always landscape (sensor-landscape, even with auto-rotate off) and the page is never rotated with CSS any more: fixes the sideways/tilted picture that sometimes appeared.
- Web HUD is always hidden in fullscreen (no more title/quality/time drawn over the native bar); the pause info moves to the left, away from the seekbar.
- Native bar: bigger play/pause (104 dp), smaller -10/+10 (44 dp).
- Page glow no longer paints over the native picture (possible black video).

## 2.25.21 (app)
- Inline (portrait, not fullscreen) player: removed the crowded controls (speed, quality chip, prev/next, PiP) so nothing collides; buttons are glass with a clear title and time.
- Update zip is flat again (no wrapper folder).

## 2.25.20 (app)
- Same-name anime in different folders (Show S1, Show S2 ...) is now ONE card on Home; the overview shows Season 1 / Season 2 tabs with episode counts, and playing an episode opens its own folder's queue.
- Overview (series page), Tasks and Player pages restyled: glass cards, ruby/white task states, neutral cover placeholders, season tag on its own line.

## 2.25.19 (app)
- Home, Files, Tasks and Settings pages restyled to match the player: glass cards, blurred header and tab bar, black/white with a little red and blue glow.
- Orange/green/blue badges replaced with neutral and ruby ones; settings rows are glass cards with white icons.

## 2.25.18 (app)
- Native player buttons (play/pause, -10/+10, seekbar) now control ExoPlayer directly and sync the page state (`__astraPaused`).
- Double tap in the centre = play/pause; left/right = -/+10 s.
- Portrait layout for the native controls.
- Glass menus: black/white base with a little red/blue tint, same on every menu and panel.

## 2.25.17 (app)
- Dark Phoenix theme: near-black neutral surfaces with a red accent (no orange). Theme colour "Ruby" is the new default; the other colours are still in Settings.
- New logo: dark tile, white wings, red flame (app icon and header).
- Menus over the video are translucent dark glass with blur; episode panel is flat black with small thumbnails.
- New slider style (thin track, small white dot) and flat switches.

## 2.25.16 (app)
- Video menu: Quality choice, then "Advanced view" (frames, resolution, decoder, live) and "Filters" (presets, sharpness, brightness, colour).
- Audio & Subtitles menu: subtitle tracks and audio tracks, with "AI subtitles" (make subtitles) and "Audio equalizer" opening as their own pages with a back arrow.
- All of it uses the same dark rounded card and orange accent; the whole panel scrolls.

## 2.25.15 (app)
- New player layout (streaming-app style): title and episode top left; Video, Audio & Subtitles, Next Episode top right; replay 10, play/pause, forward 10 in the middle; thin seekbar with time; play and volume left, Episodes centre, lock, cast and exit fullscreen right.
- Episodes opens a full-screen panel: seasons on the left, episode cards on the right, Auto next toggle.
- Settings, audio and subtitle panels drop down from the top right as a dark rounded card.
- The pause screen is on the left (big title, details, story) over a soft shade.

## 2.25.14 (app)
- Player settings menu is readable over any picture: a soft shade that fades toward the video (no flat dark box), light glass behind each control, brighter text with a shadow.

## 2.25.13 (app)
- Player buttons (previous, -10s, play/pause, +10s, next) moved below the seekbar; the centre of the picture is clear.
- Play, pause, seek and speed from the native controls now go through the page's player, so the pause screen and history stay in step.
- Double tap -10s/+10s is a bit more forgiving (350 ms).
- Player settings menu has no background panel.

## 2.25.12 (app)
- Pages slide in from the side (right = forward, left = back); native settings pages slide in and out.
- The pause screen (title, episode, stats) shows again in fullscreen.
- The screen no longer rotates outside the fullscreen player (stays upright); only fullscreen rotates.

## 2.25.11 (app)
- Smoother video: the player now runs on its own higher-priority thread, so frames are less often late when the screen or other work is busy.

## 2.25.10 (app)
- Settings choices (decoder, seek step, fit...) now open as a dropdown under the row instead of a dialog.

## 2.25.9 (app)
- Renamed everything from Astra Player to Phoenix Media: app package is now com.astracore.phoenixmedia, scripts, setup, backup name and folders. Old backups still import.
- Because the package changed, Android installs this as a NEW app next to the old one. Uninstall the old one when you are done. Old settings and history do not carry over (use Backup in the old app first).

## 2.25.8 (app)
- Settings: General, Player and Customize now open as native pages (switches and choice lists are real Android views). Other sections still open the web page.
- New code layout: each native screen is its own file and is loaded only when opened (android/.../screens/).

## 2.25.7 (app)
- Native player controls: buttons, seekbar, speed, fit/fill, lock, brightness/volume and seek gestures are now real Android views (not web), shown in fullscreen.
- Double tap left/right = -10s/+10s. Left half drag = brightness, right half drag = volume; the bar shows on the opposite side.
- "..." opens the full settings sheet; controls come back when it closes.

## 2.25.6 (app)
- New app logo: a phoenix replaces the old "A" (app icon, top bar and loading screen).
- Downloads are now named phoenix-media-v<version>.apk everywhere (GitHub builds, releases and the update script). The last "Astra" names in the app text were changed to Phoenix Media.

## 2.25.5 (app)
- Fixed a cause of very low frame rate (about 7 fps) on 60 fps videos: when some frames dropped, the app switched the video to the slower software decoder by itself. It now keeps using the phone's own decoder and only uses the software decoder when the phone cannot decode the video at all.

## 2.25.4 (app)
- Fewer dropped frames while a menu or panel is open over the video: the live blur behind panels (very heavy on weak phones at 60 fps) is switched off in the app. Panels stay see-through and slightly darker so text is easy to read.

## 2.25.3 (app)
- Smoother video: the picture now goes straight to the screen (like MX Player), which is lighter on weak phones, especially for 60 fps videos. It switches to the slower picture path only while a colour filter or pinch zoom is in use.
- Fallback for every kind of video: if the phone cannot decode a video, Phoenix Media automatically tries the built-in FFmpeg decoder, and then the phone decoders only, instead of stopping with an error.

## 2.25.2 (app)
- New orange theme: the app logo, app icon, buttons, bars and highlights are now orange. Blue and the other colours are still available in Settings > Theme colour.
- The GitHub project is now called phoenix-media. Update checks and the release page use the new address; downloads are named phoenix-media-v<version>-<phone type>.apk.

## 2.25.0 (app)
- The app is now called **Phoenix Media** (it was Astra Player). Your videos, history and settings stay as they are, and updates install over the old app. If you gave the app a custom name before, that name is kept.
- The code is split into small files (one per area), so changes are quicker and safer.
- Faster loading: the app files are shrunk when built on GitHub, and a duplicate load of the language file was removed.

## 2.24.0 (app)
- Release script now also publishes and uploads the APKs by itself if the GitHub build did not.

## 2.23.0 (app)
- Release notes on GitHub now list everything new since the previous release, not only the latest version.

## 2.22.0 (app)
- New notification style: a coloured bar on the left, a coloured icon and title on top, and the message below. Blue for notes, green for done, yellow for warnings, red for errors.

## 2.21.0 (app)
- Sleep timer in the player is now a drop-down: tap it to open the list (Off, 15, 30, 45, 60 minutes, End of episode), pick one and it closes. The remaining time shows on the right.

## 2.20.0 (app)
- New Settings menu look: an app card on top and one large rounded card below with bigger icons, titles and one-line descriptions. Tap any row to open it.

## 2.19.0 (app)
- Pinch to zoom: put two fingers on the video to zoom in or out (up to 5x) and drag with two fingers to move around. The zoom is remembered for that video only; other videos stay normal. Tap the zoom label at the top to reset.
- Volume boost: new slider in the Speed tab makes quiet videos louder than 100%.
- Replay button: when a video ends and no next episode starts (autoplay off, or the last episode), a replay button appears in the centre.
- Screenshot: "Save this frame" in the Speed tab saves the current picture to Pictures / AstraPlayer.

## 2.18.0 (app)
- Brightness and volume bars now appear on the opposite side: swipe on the left (brightness) and the bar shows on the right; swipe on the right (volume) and it shows on the left. The controls themselves are unchanged.

## 2.17.0 (app)
- Smoother playback for any video: if your phone's decoder keeps dropping frames, Astra now switches that video to the multi-core software decoder automatically and continues from the same spot.
- Faster start and better catching-up on heavy videos.

## 2.16.0 (app)

- New: when you drag the seek bar, a small picture of that moment shows above the time.
- Changed: the cast menu has a new layout with tabs: Chromecast, TV (DLNA), Screen and Link. Each tab has only what it needs, and the menu is darker and easier to read.
- New: Playback stats now show which decoder plays the video (phone chip, phone software, or FFmpeg).

## 2.15.5 (app)

- Changed: while you drag a slider in the player settings, the menu background and everything else disappears completely. Only the slider and its value stay.

## 2.15.4 (app)

- Fixed: slider colour now fills from the start of the line up to the handle. Only sliders that go below zero (like subtitle delay or equalizer) start from their middle mark.
- Changed: while you drag a slider in the player settings, only that slider stays visible, with its value, and the rest of the menu fades away.
- Changed: removed App name and Home screen shortcuts from General settings.

## 2.15.3 (app)

- Changed: swiping for brightness or volume now shows a vertical line on the side you swipe (left for brightness, right for volume), with the percentage. The swipe is also a bit less sensitive.
- Changed: the player settings menu is darker, closer to the pause menu.

## 2.15.3 (app)

- Changed: the player settings menu is darker again, about as dark as the pause screen, while still showing the video behind it.

## 2.15.2 (app)

- Changed: the speed slider is now a thin horizontal line at the top of the Speed tab in the player settings, with 0.25x to 2.0x marked below it. The speed button at the top of the player opens it. The side panel is gone.
- Fixed: the player settings menu was not see-through in the app. It now lets the video show through.

## 2.15.1 (app)

- Changed: the player settings menu, the cast menu, and the episode and chapter lists are see-through, so the video stays visible behind them.
- New: while you drag a slider in the player settings, the menu fades away so you can see the effect on the picture.

## 2.15.0 (app)

- New: a vertical speed slider in the player, from 0.25x to 3x. Open it with the speed button at the top of the player or from the Speed tab. The colour starts at 1x and goes up or down from there.
- New: a colour picker for subtitle colours, with a colour square, hue bar, hex box and quick colours. The old colour boxes did not open in the app.
- Changed: sliders have a slightly thicker track and a bigger handle.

## 2.14.2 (app)

- Changed: the player now keeps about 20 seconds ahead and 15 seconds behind the current frame. For high-quality video it keeps less, based on this phone's memory.
- Changed: video decoding is fed from a separate thread, which should give fewer late frames.
- Changed: when FFmpeg has to decode a video, it now decodes the audio too.
- Changed: while a video plays, background work in the app (task checks, animations, blur) is turned down, and helper threads run at low priority.
- Fixed: the Bold / Shadow / Border switches in Subtitle look were drawn wrongly.

## 2.14.1 (app)

- Fixed: the TV / cast button did nothing, so the Chromecast and TV window never opened. It now opens, also in fullscreen, on top of the player.
- Changed: player buttons and labels are more transparent and cleaner, with no borders.

## 2.14.0 (app)

- New: Chromecast and Google TV casting. In the TV window: how to set it up, a device list, Connect and Disconnect, and Cast this video with pause, play and stop.
- New: Online button next to the home search. Looks up anime on AniList (score, episodes, genres, synopsis).
- Changed: the Update button now opens the download page on GitHub instead of installing inside the app. This also removes the "Harmful app blocked" warning from Google Play Protect.

## 2.13.0 (app)

- New: swipe up or down on the left side of the fullscreen player for brightness, on the right side for volume. Can be turned off in Settings.
- New: picture-in-picture. Press the PiP button, or just leave the app while a video plays, and it keeps playing in a small window.
- New: a 5 second countdown before the next episode starts, with Cancel and Play now.
- New: A-B repeat and bookmarks in the player settings (Speed tab).
- New: subtitle style settings (size, colour, background, outline) now also apply to subtitles inside the video file.
- New: the app checks once a day in the background and sends a notification when a new version is out.
- New: importing watch history from MX Player now accepts .xml files too.
- New: a new app icon with no white edges, also used as the in-app logo.
- Changed: memory and CPU usage moved from General to App info.

## 2.12.12 (app)

- Fixed: after rotating the phone the page and the video could sit shifted to one side or be cut off. The page is now laid out again for the new width every time the phone rotates.

## 2.12.11 (app)

- New **Audio channels** setting (player settings, Speed tab): Stereo, Mono, Left only or Right only. Works while playing.

## 2.12.10 (app)

- Fixed: no sound when sharing the screen (screen share, Meet, Discord). Astra Player now allows its audio to be captured.

## 2.12.9 (app)

- Removed the YouTube test. It lives in its own app now (Astra Lab).

## 2.12.8 (app)

- **Update button** next to "Check for updates": downloads the new version and opens the installer. It asks for the install permission the first time. Nothing is installed unless you tap it.
- Player settings menu is back to the old look. The empty gap at the bottom of every tab is gone.
- Blue buttons inside the player are full blue again, not faded.

## 2.12.7 (app)

- Fixed updating system

## 2.12.6 (app)

- **Tap a task to see details.** For AI subtitles it shows step by step: audio read, AI model loaded, how much of the voice has been sent (for example 9:48 of 23:41), and how many subtitle lines are generated, with the latest line.
- **View the subtitle file while it is still being made** (marked incomplete, updates by itself).
- The volume bar now shows in fullscreen again.
- Seek bar, volume bar, buttons, on/off toggles and badges are blue again as before. Violet is only used for the logo and small section labels.

## 2.12.5 (app)

- Violet removed from buttons (tab bar, chips, toggles, skip button). Buttons are blue again; violet stays only on the seek bar, volume bar, logo, labels and badges.

## 2.12.4 (app)

- **Fits every phone size**, from small 320 px screens (older iPhone-size) up to the biggest modern ones. Tested on 320, 360, 375, 412 and 430 px wide screens.
- Player settings, episode list and chapter list now open as a big sheet over the whole screen on small phones instead of a tiny box inside the player.
- Toggles no longer stick out of the screen on very small phones, and the toggle knob is white.

## 2.12.3 (app)

- **Audio delay now works in the app player**, and it goes both ways: from -5 s (sound earlier) to +5 s (sound later). Change it while the video plays.
- The **Pro Engine** info now opens over the whole app, not only inside the small player.
- A second theme colour: **violet** joins the blue on the seek bar, volume bar, logo, labels and badges. Buttons stay blue. It follows the accent you pick in Settings. No gradients.
- Small player is tidier: the title no longer breaks into letters, TV and Lock show as icons, and the volume bar only shows in fullscreen.

## 2.12.2 (app)

- The Skip / Next button is now the same size and shape as the other player buttons.

- **Volume slider** next to the speaker button, 0-100%. The lower half is extra fine, so it can go quieter than your phone's lowest volume step.
- **One Skip button.** "Next chapter" and "Skip opening/ending" are now a single button. It says Skip Opening / Skip Ending while those play (also with the controls hidden), otherwise Next chapter, or Next episode when there are no more chapters. It sits a little above the time and uses the app theme. Hold it to hide it for this video.
- **Video details and Recycle bin sheets** no longer sit under the bottom bar and the play button, and you can swipe them down to close.

## 2.12.1 (app)

- **Stable release** of everything since 2.11.1: Playback stats, Pro Engine info, the new video details sheet, the Recycle bin (30 days) and the quality readout fix.
- **Playback stats and Pro Engine info** now slide up from the bottom as a see-through sheet so you can still see the video. Swipe down to close it.
- **Clear cache, explained.** Each cache item now says what it removes and what it keeps. New "Online covers & info" item. Clear all only removes thumbnails and online covers. The screen also shows what is never cleared: history, settings, AI subtitles, speech models and the Recycle bin, each with its size.
- Fixed a long frame rate number (like 23.976024627685547fps) in the paused screen.

## 2.12.0-beta.1 (app)

- **Video details, redesigned.** Hold a video to open a new sheet with a big preview, quality chips (resolution, codec, 10-bit, fps), progress, and full info: size, container, duration, bitrate, video codec and frame rate, every audio track, subtitles and chapters inside the file, last played and the full path.
- **Delete with a safety net.** Delete moves the video (and its subtitle files) to the **Recycle bin**. It stays there for 30 days, then it is deleted for good. You can Undo right away.
- **Recycle bin.** Open it from the new Bin button in Files or from Settings > Storage. See how many days each video has left, restore it to where it was, delete it forever, or empty the bin.
- **Quality readout fixed.** Tapping "Quality 720p@24fps" in the player now opens the Playback stats window.

## 2.11.2-beta.1 (app)

- **Playback stats.** Tap "Quality" in the player to open a live window: resolution, frame rate, codec, bitrate, frames shown / dropped, how much is loaded ahead, playback speed and audio details.
- **Quality now shows the frame rate** like `720p@24fps`.
- **Pro Engine info.** Tap "Pro Engine" at the top to see which player and decoder are in use, the current video format and your phone's details.
- **Watch stats chart:** the time label now sits above each bar instead of on top of it, and is larger.

## 2.11.1 (app)

- **Hero banner widget** now loads (it showed "Can't load widget" on some phones).
- **Chapters in MP4:** the app now checks what is inside the file instead of trusting its name, and tries more MP4 chapter formats. Settings > App info > "Last chapter scan" shows what it found in the last video.
- **Skip Opening / Ending button** sits right above the Next chapter button (no overlap) and in the corner when the controls are hidden. Hold it to hide it for this video; it comes back when the controls show.

## 2.11.1-beta.1 (app)

- **Update prompt.** Every time you open the app and a newer version is out, an "Update the app" window shows what is new with an Update button. You also get a notification the first time a new version appears.
- **What's new window.** After you update, the app shows what is new and what was fixed in that version the first time you open it.

## 2.11.0 (app)

- **Home screen widgets, all new.** Long-press your home screen, pick Astra Player and choose:
  - **Hero banner** - big cover of your last video, title, progress and a Resume button.
  - **Continue watching** - redesigned small widget with the cover, time left and progress.
  - **Quick actions** - Resume, Files, Tasks and Home in one tap.
  - **Watch time** - today's watch time, your streak and a 7-day chart, like a screen-time card.
- Widgets update by themselves as you watch.
- **Chapters now load in MP4, M4V and MOV files** (before, only MKV and WebM files showed chapters).

## 2.10.50 (app)

- Build tools updated to current versions.

## 2.10.49 (app)

- NEW tag on playlists: "NEW" when the whole playlist is new, "NEW 3" when some videos were added recently (uses the NEW badge duration setting). Shown on series cards and on folders in Files.
- Play and pause now show a big icon in the middle, and the play button icon turns over.
- The 2x speed badge and the middle play/pause icon are now blurred glass in your theme colour.

## 2.10.47 (app)

- New series page: tall cover with the title, rating, chips, a big Resume button and the story on top; season tabs; episodes as a 2-column grid with episode numbers like S01E01.
- Each release now comes as separate files for each phone type: `-arm32.apk` (older 32-bit phones), `-arm64.apk` (newer phones) and `-universal.apk` (works on both, bigger). The in-app update picks the right one for your phone.

## 2.10.46 (app)

- Double-tap redesigned: skipping shows a half-circle glow with moving arrows and the total seconds. Keep tapping to keep adding (10s, 20s, 30s...). Double-tap in the middle shows a big play or pause icon.
- Animations now work on weak phones too: Low-memory mode only removes blur and shadow effects and list entrance animations; buttons, switches, toasts and the double-tap effect still animate.
- New animations: settings menu rows and sections, task list, button presses, option buttons, notes and messages.

## 2.10.45 (app)

- New Subtitles settings look: offline speech models and online AI in grouped boxes, model and language choices as scrolling buttons (installed ones have a green dot), and a download / delete row that shows the chosen model and its size.

## 2.10.44 (app)

- Presets now move the slider colour line and the value bubble right away.

## 2.10.43 (app)

- New slider look everywhere: slim line, round knob and a value bubble that stays above the knob.
- Subtitle sync and audio delay: value box with - and + buttons on top, one full-width slider line below.

## 2.10.42 (app)

- Audio delay redesigned: type an exact value, drag the slider, or tap a quick preset (0.1s, 0.25s, 0.5s, 1s). Reset button included.
- New "Screen fit" setting in Player: Fit, Fill or Auto. Auto fills the screen only when that crops about 15% or less of the picture.
- Fill screen now also works in the app player.
- All on/off switches have a new look (I = on, O = off).

## 2.10.41 (app)

- New settings look: General and Player as big tiles, other sections grouped in one box.
- Options with a few choices (seek step, low-memory mode, video decoder, performance, network mode, sleep timer, NEW tag) are now tap-to-pick buttons instead of dropdowns.
- Every setting description was re-checked against what the app really does and reworded to match.
- New notifications: title, line, message and a progress bar. They slide in from the right and out to the left.

## 2.10.40 (app)

- Subtitle background now sits only behind the words, line by line, instead of one dark block.
- Subtitle look menu: background colour and transparency, box corners, box padding, line spacing, letter spacing, text opacity, shadow blur and shadow colour.
- Colour picking: every colour (text, border, background, shadow) has a colour picker plus a hex box where you can type a value.
- Changed security functions.

## 2.10.39 (app)
- Player buttons (play, previous, next, episodes, settings, fullscreen) sit a little lower, closer to the bottom edge. The seek bar and everything above it stay where they were.
- Changelog rewritten to list only what is new in each version.

## 2.10.38 (app)
- **Update channels:** Settings > App info > Updates has a channel choice: Stable, Beta, Alpha or Experimental. Stable offers only stable releases; the others also offer early builds.
- Early builds (versions ending in `-beta.N`, `-alpha.N`, `-experiment.N`) are published as pre-releases, with the channel in the release title.

## 2.10.37 (app)
- README tidied.

## 2.10.36 (app)
- New icon that fills the whole square.
- A big play button appears in the middle of the picture when paused.
- Hold the picture to play at 2x speed; a ">> 2x Speed" badge shows at the top while you hold.
- New notification style: tinted card, coloured side stripe, icon, title with text and a close button.
- Task Manager timers stop for paused, stopped and failed tasks, and the running timer updates every second.
- The background notification is shown only while a subtitle task is running.

## 2.10.35 (app)
- New logo (app icon and header).
- **Files:** search covers the whole storage (folders, videos, subtitles) and shows where each result is. Folders show how many folders, videos and subtitles they hold. A "Grant permission" button appears when storage access is off. System folders are hidden.
- Hold menu on a video shows the picture of the video, size, date and format, with a Copy path button.
- "Add subtitle file" in fullscreen opens the phone's file chooser.
- Filter and equalizer sliders follow presets.
- **AI subtitles:** choose a backup model that is used if the first one does not finish (for example Online first, Whisper Base second).
- Thumbnails skip dark first frames. In Online mode, YouTube downloads named like `Title [Uploader] [720p].mp4` get their YouTube thumbnail when the title matches.

## 2.10.34 (app)
- Includes everything from 2.10.26 to 2.10.33.

## 2.10.33 (app)
- **Language** (Settings > General): English, Hindi, Spanish, French, Portuguese, German and Indonesian for menus, settings and main buttons.
- **Open with Astra Player:** the app appears when you open a video from a file manager or another app.
- The player picture has rounded corners that match the player border.
- Series page: full-height list without the bottom bar, episode numbers on thumbnails while frames load, and the frames you are looking at load first.

## 2.10.32 (app)
- All text in the TV connect dialog is in English.

## 2.10.31 (app)
- App messages and battery warnings appear as side notifications. One neutral card; only its side stripe changes colour (green done, yellow warning, gray neutral, blue info, red error).

## 2.10.30 (app)
- Task Manager shows app messages and battery warnings.

## 2.10.29 (app)
- **Whisper runs inside the app.** Download Whisper Tiny or Base (Settings > Subtitles), then pick it as the subtitle model. It works offline, can translate to English and shows real progress.

## 2.10.28 (app)
- **Choose the AI model for subtitles** (Offline Vosk, Offline Whisper or Online with your API key) in Settings > Subtitles and in the Make subtitles card. The choice is remembered.
- **Cast to TV (DLNA/UPnP):** player > TV > Cast to TV > Find TVs. The TV plays from your current position; pause, play and stop from the same dialog. Chromecast is not supported yet.

## 2.10.27 (app)
- **Enhanced backup:** history, settings, watch stats and your subtitle files in one file. Backup list with Restore, Restore from any file, and optional Auto backup (every 7 days, keeps the last 5).
- **Import watch history** (Settings > Storage) from an MX Player database copy, or a .json / .csv list.
- **Home screen:** long-press the app icon for Resume, Files and Tasks; add icons for them from Settings > General; a Continue watching widget.

## 2.10.26 (app)
- **Cinematic series page:** big cover, title, rating, year, genres (Online mode), synopsis, a Play / Resume button that picks the right episode, and the episode list with thumbnails and progress.

## 2.10.25 (app)
- **Pause and Resume for AI subtitle tasks**, also after the app was closed. Resume continues from the last finished part.
- **Subtitle sync:** type an exact delay, `-` / `+` buttons (hold to repeat) around a slider, Reset. Precision 0.01 s.
- **Sleep timer** in the player settings: Off, 15, 30, 45, 60 min or end of episode, with a live countdown.
- **Watch stats** (Settings > Watch stats): today, this week, all time, streak, last 7 days, episodes finished, most watched series.

## 2.10.24 (app)
- The app background keeps its original colour everywhere.
- Task Manager shows real progress while subtitles are made (offline and online).
- Cleaner subtitle picker in fullscreen.
- "Fix video" buttons removed.

## 2.10.23 (app)
- The player opens with the last watched video (paused at its saved position) and its series queue.
- Resume on Home fills the Current Series Queue.

## 2.10.22 (app)
- Whisper Tiny (about 75 MB) and Whisper Base (about 142 MB) can be downloaded in Settings > Subtitles.
- "Open source licenses" list in App info; LICENSE and THIRD_PARTY_NOTICES.md added.

## 2.10.21 (app)
- **Online mode covers:** AniList (anime), TVmaze (series), iTunes (movies) and Wikipedia, no keys needed. A cover is used only when the title really matches. Covers are saved on the phone. Files with a YouTube id in the name get YouTube's own thumbnail.
- Home history lists only watched videos.
- Online AI subtitles use less memory, with 5-minute parts on phones with little RAM, and show clear reasons in the task card when something goes wrong.

## 2.10.20 (app)
- **App info page:** name, version, last updated, developer, package, Android, device, CPU, memory, data folder, first installed, a GitHub button and a "Buy me a coffee" button (off until it is set up).
- **Update check:** looks at the GitHub releases and offers a newer version with its notes and a Download button.
- The subtitle file picker opens on top of the fullscreen player, starting in the folder of the video you are watching.

## 2.10.19 (app)
- **Files menu redesigned:** FILES title with a Show Hidden Files tick, search, Back and Set Default Root, then rows with the original folder and file names, size, date and type. Hidden files are off by default.
- The bottom tab bar and the resume button are hidden while Settings is open.
- App info page in Settings: version and build, package, Android version, device, CPU, memory, data folder, install and update time.

## 2.10.18 (app)
- File lists show size, date, NEW and "played" chips. The subtitle picker uses the same look.
- Lighter on the GPU: solid colours instead of live blur on the bars and Settings window.

## 2.10.17 (app)
- Settings > General has a button that opens Android's battery list, so you can set Astra Player to Unrestricted.
- **Tasks survive closing the app:** unfinished jobs come back as Paused and can be resumed or cancelled.
- **Task Manager top bar:** type dropdown (All / Active / Paused / Canceled / Failed / Completed), task count, Clear and Stop all.
- **Themes:** accent colour (Blue, Red, Orange, Yellow, Green, White) and a pure black background switch (Settings > Customize).
- New sliders in filters and equalizer: filled from the neutral point, value bubble while dragging, 5% / 10% steps.

## 2.10.16 (app)
- Top bar sits correctly under the system bar.
- Background work is more reliable: a service keeps the app running while the app is open and while subtitle tasks run, and the app can use a bigger memory heap.

## 2.10.15 (app)
- System status and navigation bars stay visible in portrait; the app sits clear of them. They hide only in fullscreen video.
- **Phone back button** works everywhere: closes menus and panels, leaves fullscreen, steps back through Settings and views, goes up a folder in Files. On the home page it sends the app to the background.
- The 3-line menu is replaced by the bottom tab bar. Tap the app name for Home.
- **Settings rebuilt:** a start page with General, Player, Storage, Customize and Subtitles, each with its own page.
- **Subtitles page:** Offline Subtitle Models (language list, Download / Delete / Cancel) and Online AI Subtitles (service, API key with show / hide, model list with "All models (best first)").
- **Task Manager redesigned:** count tiles that also filter, compact cards with a progress ring and small icon buttons. The tab bar shows a badge with the number of running tasks.
- AI subtitle jobs keep running when you leave the app or turn off the screen.

## 2.10.14 (app)
- **Seek bar rebuilt:** one tall touch area, time bubble while dragging, the picture seeks when you let go. The length comes from the player itself.
- Previous / Next episode sit in the bottom row. Double-tap the left or right side of the picture to jump 10 s.
- UI size also works in fullscreen.
- One quick press animation on every button.
- A series is named after the folder that holds its videos.
- **File lists like a file manager:** NEW tag, size, date and "Played 3 days ago". Settings > Customize: NEW period and a details switch.
- **Floating resume button** (bottom right) continues the last video from any page. Can be turned off in Customize.
- **Video decoder** (Settings > Player): Auto, Hardware only, or Software (FFmpeg) first.
- **Storage:** app data lives in `Android/data/com.astracore.astraplayer/files/` (`data/`, `subtitles/`, `models/`). Settings > Storage shows the folders and sizes. Use Backup for a safe copy.
- Subtitle downloads are saved as .srt into `Download/<AppName>-subtitles/` and backups into `Download/<AppName>-backup/`. Settings > Storage lists them with Delete / Delete all and has Clear buttons for AI subtitles and the thumbnail cache.
- **Performance setting:** Fast (default) uses more of the phone: parallel subtitle recognition, longer video read-ahead, more thumbnail workers. Balanced uses half.
- Offline speech models are downloaded on demand (about 40-50 MB per language) with progress in the Task Manager, so the APK stays small.

## 2.10.12 (app)
- **Settings** split into sections: General, Player, Customize, Storage, AI subtitles, System. The gear in the header opens it.
- UI size moved into Settings > General.
- **Customize:** hide Previous / Next, Next chapter / episode, TV, Lock or the quality chip.
- **Task Manager in the app:** AI-subtitle jobs with progress, Stop, Stop all, Clear finished and Retry.
- Top-left title: big title with the blue " • S01E02", then length, size and file type.
- The top-right button says NEXT CHAPTER (or NEXT EPISODE).
- New look: bottom tab bar (Home, Player, Files, Tasks), softer rounded cards.

## 2.10.11 (app)
- One play button; Previous / Play / Next stay visible while paused.
- Seek bar sits a little higher.
- More transparent controls and panels.
- Settings sheet scrolls to the last option.

## 2.10.10 (app)
- UI size works at every value (80%, 90%, 110% and so on).

## 2.10.9 (app)
- Fullscreen and landscape always use 100% size.

## 2.10.8 (app)
- **Offline subtitles by default:** Vosk speech-to-text runs on the phone; a small language model is downloaded once. Online AI (Groq / OpenAI key) stays optional.
- Subtitle lines are 8-12 words, break at sentence ends or pauses and use word timing.
- Audio and subtitle tracks show the names from the file ("Hindi", "English [Full]").
- Settings are kept even when the app is swiped away.
- Settings > App name has a new layout and a button that adds a home-screen icon with your name.
- The folder picker opens at the main storage.

## 2.10.7 (app)
- Settings tabs, episode list and chapters scroll with a finger, also in fullscreen.

## 2.10.6 (app)
- Previous / Play-Pause / Next buttons in the centre of the picture.
- Seeking jumps to the nearest keyframe, instant even on slow phones.
- Embedded subtitles (SRT, ASS, WebVTT, image subtitles) are drawn by the native player.

## 2.10.5 (app)
- **Online AI subtitles** (Groq / OpenAI Whisper): audio is decoded on the phone and sent in 10-minute parts; results are saved and reused. Add the key in Settings > Subtitles.
- **Rename the app** in Settings (top bar, page title, welcome text).
- New logo.

## 2.10.4
- Task Manager: the "converting video" card shows resolution, speed, fps and running time.

## 2.10.3
- "Fix video" button in the Speed and Quality tabs.

## 2.10.2
- Converted-video cache is kept between about 200 MB and 800 MB; the oldest converted videos are removed first.

## 2.10.1
- Quality and hardware-encoder choices are remembered.
- A 10-bit video that has not started after 40 s steps Auto quality down and retries.

## 2.10.0
- 4 MB read-ahead block cache in RAM (up to 200 MB) for smooth 100 Mbps+ files, even from slow storage.
- New quality: 1080p at 5 Mbps.

## 2.9.1 (preview)
- The picture follows the page scroll frame by frame.

## 2.9.0 (preview)
- View-size button (aA) in the header; edge-to-edge under the camera notch; fullscreen hides the page behind the player.
- Restore opens the file manager; Backup saves into the Download folder.
- MKV chapters (Opening / Ending / Preview) and MP4 (mov_text) subtitles.

## 2.8.0 (preview)
- The native picture sits exactly under the player box; real fullscreen with native rotation.
- Settings button next to the engine badge in the header.

## 2.7.0 (preview)
- Embedded subtitle tracks (SRT/ASS with styling and positions) and audio-track switching without conversion.
- Equalizer, bass boost, virtualizer and reverb using the phone's audio effects.
- Brightness, contrast, saturation, hue and warmth filters.

## 2.6.0 (preview)
- **Standalone Android app:** no Termux, no Node. Native ExoPlayer with hardware decoding first and FFmpeg as the fallback (10-bit HEVC and more), the same web UI, history and settings stored in the app.

## 2.5.0
- Settings: cache screen with sizes and clear buttons.
- Library search ignores case, accents and punctuation, and matches words in any order.
- Backup and restore of watch history and settings in one JSON file.

## 2.4.0
- **Conversion cache for 10-bit / HEVC videos:** a finished conversion replays instantly from any position.
- Conversion keeps running while the video is paused or buffering.
- Quality tab in the player settings (Auto, 4K, 2K, 1080p, 720p, 480p, 360p); the choice is saved.
- Filters tab: preset dropdown with many presets, custom filters you can name and delete, sliders with +/- buttons.
- Equalizer: presets, 5 bands, reverb, bass boost and virtualizer.
- Themed controls: YouTube-style seek line, round +/- sliders, blue/white progress bars, one-line dropdowns.
- Notifications coloured by message: green (done), yellow (warning), red (error), blue (info).

## 1.21.7
- Previous release.
