---
version: 1
slug: "src-app-dashboard-page-tsx"
primary_target: "src/app/dashboard/page.tsx"
related_targets: []
---

## Scope and mode
Operate. The whole logged-in app shell (Resumen, Clientes, Finanzas, Equipo, Rendimiento, Calendario, Perfil, Admin). Audience: the marketing/referral team, phone first, laptop second.

## Direction contract
THESIS: The app is the team's timing tower. Every screen reads like a live race board: who leads, who gained, who has a gap, what is the next sector. It refuses the default of identical bordered green panels with emoji icons and a different accent colour per page.
OWN-WORLD: Carbon blue-black ground (not green), one volt-mint accent that matches the logo and owns every live state, purple only for "record/best", yellow for pending, red for loss. Saira for display and headings, Geist for interface text, Geist Mono for every number. 12px cards, 8px controls, chamfered header corner, hairline top edges that colour by trend like sector times. No dot grid, no emoji as icons, no gradient text.
STORY: A member opens the app and in one glance sees their lap: today's ten sectors (plan), their points, their gap to the leader, and the one action to take next. They believe the team is moving and that their effort is visible.
FIRST VIEWPORT: Slim page header (title in Saira with chamfered corner, actions on the right, no giant banner). Below it a "lap" strip: segmented bar of today's tasks, streak and goal as three mono readouts, and a single primary button. KPI tiles in an auto-fit grid that fills the row, numbers in Geist Mono, hairline top edge green or red by trend. On phones everything stacks, the CTA is full width, the bottom bar is five flat tabs, the FAB floats above it.
FORM: Assigned candidate 4 of my grounded list (broadcast timing board, F1 style), seed key b4737b72. Signature move: the ranking and today's plan behave like timing rows and sectors (position tab, mono gap to leader, segmented sector bar that fills as tasks complete).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
