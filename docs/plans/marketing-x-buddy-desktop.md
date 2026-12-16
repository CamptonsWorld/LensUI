# Lens Buddy across the desktop: launch plan and 30 posts

For Campton, 2026-12-16. Follows `lens-on-x.md` (the 0.7.5 Buddy arc, posts 1 to 50). These are posts 51 to 80, for when the Buddy becomes the face of Lens across the desktop. Every post waits until its feature is in a build people can download, and nothing is posted without your yes on the batch.

## The story, in three acts

| Act | When | The one idea | Posts |
|---|---|---|---|
| 1. Meet it | 0.7.5 | A figure you make and talk to (posts 19 to 30) | 19 to 30 |
| 2. It lives on your desk | the release that ships Desk Buddy | It leaves its window: stands on the Dock, reacts to what Lens and your PC are doing | 51 to 66 |
| 3. It's Lens's face | the release that makes it the default avatar | Voice, Chat, the phone and setup all show the same Buddy you made | 67 to 80 |

Each act gets the same shape as 0.7.5: 3 days of tease, a pinned film on release day, then one short clip a day for 10 days, then one Buddy post a week (Thursday) between acts.

**Mock-up footage (2026-12-16).** The Buddy thread's desktop mock-up (`tools/parity/buddy/desk.tsx`, 70 s loop) shows posts 51 to 57, 61, 62, 64, 67 and 70. Recorded as `buddy-desk-mockup-16x9.mp4` (`node tools/media/buddy-film.mjs --page desk.html`) to plan the act 2 film, not to post. Not built yet: the Lens Chat body (68), outfits per theme (63), the phone face (69).

## The hero film for act 2

A 45 s screen recording on CAMPTOP (real desktop, real GPU, 1080p60), no cuts faked:
1. A normal desk. The Buddy rises onto the Dock rim and waves (4 s).
2. You play music: headphones on, a small nod on the beat (6 s).
3. A notification lands top right: it glances, then back (4 s).
4. You ask Lens something: it looks up and thinks, then smiles when it's done (8 s).
5. Lens needs your OK: it turns and looks straight at you (4 s).
6. You start a game: it steps out of the way and comes back after (6 s).
7. "Lens, put the top hat on." It does (5 s).
8. End card: "Lens Buddy. On your desk." (4 s)

If the cloud can draw a desktop scene from the Buddy thread's show (a `scene=desk` or similar), the film is recorded frame by frame the same way as today's; otherwise it's the PC recording.

## Posts 51 to 80

Each line: the post · what it needs to have shipped · media · first reply.

### Act 2: it lives on your desk

51. Your Buddy can leave its window now. It stands on the Dock and keeps you company while you work.
Needs: Desk Buddy · Media: act 2 hero film (pin) · Reply: release

52. Put on music and it puts on headphones.
Needs: follows Lens (Music) · Media: 6 s clip · Reply: site

53. A notification comes in. It glances over, then goes back to what it was doing.
Needs: glances (20) · Media: 5 s clip · Reply: release

54. When Lens needs your OK, it turns and looks right at you. Hard to miss, easy to ignore.
Needs: Desk Buddy + Lens states · Media: 5 s clip · Reply: site

55. Start a game or a meeting and it steps aside. It comes back when you're done.
Needs: calm-down (21) · Media: 8 s clip · Reply: site

56. Focus session on: it gets a mug and goes quiet.
Needs: follows Lens (Focus) · Media: 5 s clip · Reply: none

57. Drag it anywhere. It remembers where it lives.
Needs: Desk Buddy · Media: 6 s clip · Reply: release

58. Clicks pass straight through it. It's on your desk, never in your way.
Needs: Desk Buddy · Media: 6 s clip of clicking past it · Reply: site

59. It's left out of screenshots and screen shares unless you say otherwise.
Needs: Desk Buddy capture setting · Media: side-by-side still · Reply: site

60. Hover it to wake it. Right-click for how lively it is, sleep, or hide for an hour.
Needs: hover/menu (23) · Media: 6 s clip · Reply: release

61. A long job finishes and it puts on a party hat.
Needs: follows Lens (done) · Media: 4 s clip · Reply: none

62. "Lens, put the top hat on." Done.
Needs: Ask Lens to change it (22) · Media: 6 s clip · Reply: site

63. One outfit for each theme. Switch to Bevel 95 and your Buddy dresses for it.
Needs: outfits per theme (27) · Media: 8 s clip · Reply: site

64. Lens Music playing, Showtime on: it dances.
Needs: dances to music (34) · Media: 8 s clip · Reply: Buddy page

65. Battery saver on: it sleeps and draws nothing.
Needs: calm-down (21) + measured power · Media: still · Reply: site. Only once the power draw is measured on a laptop.

66. Show us your desk with your Buddy on it. We'll repost the best, with credit.
Needs: Desk Buddy · Media: your desk · Reply: none

### Act 3: it's Lens's face

67. Talk to Lens out loud and your Buddy is the one listening.
Needs: face of Lens Voice (15) · Media: 10 s clip with sound · Reply: release

68. Any chat in Lens Chat can wear a Buddy. It moves while it types.
Needs: Chat agent body (16) · Media: 8 s clip · Reply: site

69. Your Buddy on your phone. Lens Mobile shows the same one you made on your PC.
Needs: Lens Mobile face (26) · Media: phone and PC side by side · Reply: site

70. New PC? The last page of Lens setup is your Buddy saying hello.
Needs: setup hello (24) · Media: 6 s clip · Reply: release

71. One body for Lens: the orb, a pet, or your Buddy. Your pick in Settings.
Needs: one body (18) · Media: Settings still · Reply: site

72. "How do I change my wallpaper?" Your Buddy answers, then shows you where.
Needs: it knows Lens (8) · Media: 10 s clip · Reply: site

73. Make one, send it as a line of text, and your friend's Lens shows your Buddy.
Needs: share (shipped in 0.7.2 studio) · Media: 8 s clip · Reply: Buddy page

74. A Buddy for every theme pack, made by people who use Lens. In Lens Apps soon.
Needs: shareable Buddies in the store · Media: grid still · Reply: site

75. It answers with the AI you picked. Pick a model on your PC and the whole talk stays there.
Needs: brains (shipped) + Desk Buddy talk · Media: 10 s clip, local model · Reply: site

76. Your Buddy never speaks first. Small rule, big difference.
Needs: none beyond 0.7.5 · Media: 6 s idle clip · Reply: none

77. Motion reduced? It holds still and only blinks, on the desk too.
Needs: Desk Buddy · Media: still · Reply: site

78. Behind the scenes: how a Buddy stands on the Dock without slowing your PC.
Needs: measured numbers · Media: a chart of frame time per liveliness level · Reply: repo. Only with measured numbers.

79. Thursday Buddy: one new thing to wear, picked from your replies.
Needs: a new item shipped · Media: 5 s clip · Reply: none. Weekly.

80. Lens Buddy, one month on: what you made, what we changed, what's next.
Needs: a month of releases · Media: a grid of your posted Buddies, with credit · Reply: release

## Never in these posts

- "AI friend", "AI companion", "your AI buddy". The Buddy is a figure you make; the answers come from the AI you picked.
- "Learns about you", "remembers everything". Lens Magic keeps no profile.
- A feature that isn't in a downloadable build. "Coming soon" only with a real release in sight.
- Clay looks (Porcelain, Petal, Fern) until the Buddy thread lifts the hold.
