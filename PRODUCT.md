# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Primary: the members of Bau's marketing / referral team for Exness (spanish, Argentina). Each person opens the app several times a day, mostly on a phone between tasks and on a laptop for admin work, to log new clients, track qualified clients, record income and expenses, follow their daily plan and see how the team is doing.
Secondary: admins (Bau and uplines) who send broadcasts, give bonus points, review the monthly ranking and hand out prizes.
Confirmed by the user in this session: the audience is a marketing team. Everything else above is inferred from the repository.

## Product Purpose
NEXT LEVEL is the team's operating system: a CRM for referred clients (new, qualified, inactive), personal finance and commission tracking, a daily action plan with streaks and points, a team tree with indirect commission, a monthly ranking with prizes, and a calendar for group calls. Success is that each member logs their activity daily and the team keeps momentum without chasing people.

## Positioning
A private team app that combines a referral CRM, commission math and gamified daily habits in one place, built around one Exness referral network. A generic CRM or a spreadsheet cannot show the team tree, the indirect commission and the monthly ranking together.

## Operating Context
Spanish (rioplatense voice, "vos"), ARS and USD amounts, Argentina time zone (UTC-3). Used installed as a PWA on phones and in the browser on desktop. Data lives in Supabase (RLS). Deployed on Vercel at app-equipo-three.vercel.app.

## Capabilities and Constraints
Existing routes: Resumen (home), Clientes, Finanzas, Equipo, Rendimiento anual, Calendario, Perfil, Admin. Existing mechanics that must keep working: points and levels (Novato, Bronce, Plata, Oro, Diamante), streaks, daily plan, weekly challenges, notifications and push, team feed, month-change celebration, level-colored avatars. Stack: Next.js 16 App Router, React 19, Tailwind v4, TypeScript. Routes, data model and Spanish copy stay as they are.

## Brand Commitments
Name NEXT LEVEL. The existing logo mark (public/loading-mark.png, the circular R glyph) stays. Spanish voice with "vos".

## Evidence on Hand
Real production data and a logged-in session exist for screenshots. No customer logos, testimonials or benchmarks exist and none may be invented.

## Product Principles
1. The next action is always one tap away.
2. Numbers are the content: money, points and counts must read instantly and never get clipped.
3. The same screen must be excellent in a thumb's reach on a phone and in a wide laptop window.
4. Recognition for effort is part of the product, not decoration.

## Accessibility & Inclusion
Reduced motion is respected everywhere. Body text keeps AA contrast in both light and dark themes.
