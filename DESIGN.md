# English Mastery — Look (app v1.18)

There are two colour themes. Settings › מראה offers three choices: automatic (follows the device, the default), "יום רך" (light) and "לילה זוהר" (dark).
- The choice is saved in the profile (`theme`) and in `localStorage` (`em-theme`).
- The `localStorage` copy is applied before the first paint, so the screen does not flash in the wrong theme.

## Tokens

All colours are CSS variables on `[data-theme=light|dark]`; components use only these variables.

| Token | יום רך | לילה זוהר |
|---|---|---|
| Background / card | `#F5F1E8` / `#FFFDF8` | `#0C110E` / `#141C18` |
| Text / muted | `#1E2A23` / `#5B675F` | `#F2EDE2` / `#AEB9B1` |
| Main button | forest `#24392D`, ivory text | champagne `#E2C27E`, dark text |
| Hero band | forest `#24392D` | `#13201A` |

Each skill has its own hue: `--h-<skill>` for lines and labels, and `--g-<skill>` for the soft glow behind its illustration.

| Skill | Hue |
|---|---|
| Reading | green |
| Speaking | amber |
| Vocabulary | blue |
| Grammar | terracotta |
| Writing | olive |
| Listening | plum |

## Type

| Font | Used for |
|---|---|
| Frank Ruhl Libre | Headings and numbers |
| Assistant | Body text |
| Fraunces italic | English labels and the brand name |

The fonts load from Google Fonts. Offline, the system fonts are used instead.

## Home screen

- **Hero band:** greeting, date and three numbers: study days this month, minutes today, words to review.
- **Six equal tiles, one per skill.** Each tile has:
  - a line illustration with a soft glow
  - a status chip
  - a line about today's content
  - the estimated minutes
  - a progress ring (done = 100%; otherwise the time spent relative to the estimate, at most 95%)
- **Hover:** a tile lifts slightly. The movement is disabled when the device asks for reduced motion.

Design mockups: the "English Mastery: הדמיית עיצוב" canvas.
