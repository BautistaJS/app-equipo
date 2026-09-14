# Cartera en Equipo

Versión multi-usuario de "Colchón y Cartera": cada persona tiene su propia
cuenta (email + contraseña), sus propios clientes y finanzas privados, y
aparece en el árbol de equipo de quien la invitó. La comisión indirecta por
nivel se calcula sola.

Stack: **Next.js 16** + **Supabase** (auth + Postgres con Row Level
Security) + **Vercel**.

## 1. Crear el proyecto en Supabase

1. Andá a [supabase.com](https://supabase.com), creá una cuenta si no
   tenés, y creá un **New project** (elegí una contraseña de base de datos
   y guardala).
2. Cuando el proyecto termine de crearse, andá a **SQL Editor** → **New
   query**, pegá todo el contenido de [`supabase/schema.sql`](supabase/schema.sql)
   de este repo, y dale **Run**. Esto crea las tablas, la seguridad por
   usuario y la función de comisión indirecta.
3. Andá a **Authentication → Providers → Email** y **apagá "Confirm
   email"**. Así, al crear una cuenta queda activa al instante — no hace
   falta armar el flujo de "confirmá tu email" para un equipo chico de
   confianza. (Si preferís mantenerlo activo, andá a Authentication →
   Templates y contame, y ajustamos el login para ese caso.)
4. Andá a **Project Settings → API** y copiá dos valores:
   - **Project URL**
   - **anon public key**

## 2. Conectar el proyecto local

En esta carpeta:

```bash
cp .env.local.example .env.local
```

Abrí `.env.local` y pegá ahí los dos valores del paso anterior:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxxxxxxxxxxxxxxx
```

Después:

```bash
npm install
npm run dev
```

Abrí `http://localhost:3000` — la primera cuenta que crees queda como
**líder del equipo** (sin invitador). Las siguientes personas eligen quién
las invitó al registrarse.

## 3. Subir a Vercel

1. Subí este repo a GitHub (podés usar `gh repo create` o hacerlo desde la
   web de GitHub y después `git remote add origin ... && git push`).
2. Andá a [vercel.com](https://vercel.com), **Add New → Project**, elegí
   ese repo.
3. En **Environment Variables**, agregá las mismas dos variables que
   pusiste en `.env.local` (`NEXT_PUBLIC_SUPABASE_URL` y
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
4. Deploy. Listo — te da una URL pública (tipo
   `cartera-equipo.vercel.app`) que podés compartir con todo el equipo.

## Qué incluye esta primera versión

- **Login real** con email y contraseña (Supabase Auth) — cada persona
  entra con su propia cuenta.
- **Clientes**: alta, edición, borrado, marcar como calificado con
  comisión automática por tramo de fondeo (300→US$50, 600→US$100,
  1000→US$200), filtro "sin calificar" (siempre global) y filtro por mes.
- **Finanzas**: gastos/ahorros/inversión/sueños con categoría.
- **Resumen**: KPIs del mes.
- **Equipo**: tu árbol de referidos, comisión indirecta configurable por
  nivel, tabla de miembros con lo que calificó cada uno este mes.
- **Privacidad real**: cada usuario solo puede leer y escribir sus propios
  clientes y finanzas (Row Level Security en Postgres) — no es "por
  convención" como en la versión anterior, es la base de datos la que lo
  impide.

## Qué falta (de la versión anterior en Artifact) si lo querés después

- Calculadora de Spread/CPA con tipo de cambio y % de ahorro
  personalizado.
- Sección "Resultados 2026" con el historial cargado del Excel.
- Desglose de gastos por categoría con barras.

Pedímelo cuando quieras y lo sumamos sobre esta misma base.
