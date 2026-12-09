---
id: phone-and-gestures
title: Phone & gestures
summary: See and use your desktop from your phone, message Lens, answer your agents, and play the Arcade.
minutes: 4
order: 13
requires: config.mobile exists
requiresNote: Lens Mobile isn't in this build yet. This lesson unlocks when it lands.
---

## Turn on Lens Mobile
show: settings:mobile:Lens Mobile
check: config.mobile.enabled == true

Lens Mobile is off until you turn it on. It only answers phones on your home Wi-Fi, and nothing goes through the internet.

## Pair your phone
show: settings:mobile:Pair a phone
check: event:phone-paired

Press Pair a phone and point your phone's camera at the QR code. The page opens in your phone's browser with no app to install. Add it to your home screen so it opens full screen next time. The code works once and expires after five minutes.

## Use your desktop from the phone
Desk shows your screen live. Tap to click, hold to right-click, drag with one finger to move things, and pinch to zoom. Turn your phone sideways and the desktop fills it. Chat sends messages to Lens, which can do things on your PC, and Agents shows what Lens, Claude or TribeCode wants your OK for. These need What phones can do set to Everything.

## Try the remote
Remote has the rest. On Trackpad, drag one finger to move the pointer, tap to click, tap with two fingers to right-click and drag two fingers to scroll. Keys types into whatever is focused, Media is a remote for music and slides, and Play is a game controller.

## Wave at your camera (optional)
show: settings:handsfree:Camera gestures
check: config.gestures.enabled == true

Camera gestures are off until you turn them on. By default the camera is only on while music or a video plays, and the camera light shows whenever Lens is watching. Video stays on this PC and is never saved or sent. Hold an open palm still to wake it, then swipe to change desktop, swipe up for the Overview, pinch to play and pause, or pinch, hold and slide to change the volume. Each gesture can do something else, or nothing: pick under Your gestures. Practice shows what Lens sees before you rely on it.

## Play a game
show: settings:mobile:Lens Arcade
check: event:arcade-played

Open the Arcade and pick Star Catcher, Paddle Duel or Lens Says. Phones join from Remote › Play, your hand works when camera gestures are on, and the arrow keys always work.
