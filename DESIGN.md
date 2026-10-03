# Design

World: "torre de tiempos" (a live race timing board). Operate mode. The app reads like a broadcast timing screen: who leads, who gained, what is the next sector.

## Color
- Carbon blue-black ground, never green. Dark: bg #090d14, surface #101622, raised #171f2e, line #222b3d. Light: bg #eef1f6, surface #ffffff, line #d3dae6.
- One accent, volt-mint (dark #34f0a8, light #07784f), same on every page. It owns every live state: primary buttons, active nav, completed sectors, focus rings, selection.
- Roles: purple = record/best, gold = points and streak, cyan = secondary series, yellow = pending, red = loss. Trend colours the 2px top edge of KPI tiles like sector times.
- Accent per section was removed on purpose (`.theme-*` are neutralised in mundo.css).

## Type
- Saira 500-800 for page titles, headings and the position tab. Geist for interface text. Geist Mono, tabular, for every number.
- Labels are sentence case. No tracked uppercase eyebrows, no gradient text, no emoji as icons (Lucide, one stroke weight).

## Shape and depth
- 12px cards, 8px controls. Elevation is declared once, as a 1px border; panels carry no shadow. Shadows only on overlays and the FAB lift.
- Signature shape: page header with a chamfered top-right corner and a 2px accent line that traces once on entry.

## Components
- Page header (SectionCover): icon chip, title, subtitle, actions on the right; actions become one horizontally scrollable row on phones.
- KPI tile: mono value, trend arrow in text, trend-coloured top edge. Grid fills the row (7 tiles = 4 + 3, 2 columns on phones).
- Plan de hoy: ten sector segments that fill with the accent as tasks are done, rows with a Lucide chip.
- Ranking rows: position tab with a slanted edge, mono points, gap to the leader.
- Bottom bar (phones): five flat tabs, a 2px indicator on the top edge, FAB floats 14px above it.

## Motion
Exponential ease-out only. Header trace and tile edges draw on entry, sectors fill with a short stagger, theme changes cross-fade. Everything is disabled under prefers-reduced-motion.

Source of truth for tokens: src/app/globals.css (palette) and src/app/mundo.css (world overrides).
