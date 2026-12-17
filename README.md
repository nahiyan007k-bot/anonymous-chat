# Anonymous Random Chat — starter MVP

A dark, responsive, text-only anonymous chat interface. The included frontend has a preview mode and a Supabase integration scaffold.

## Run locally
1. Install Node.js (18+).
2. In this folder run `npm install`.
3. Run `npm run dev`.
4. Open the local URL printed by Vite.

Without Supabase credentials the page runs in **preview mode**. It is not connected to real strangers.

## Connect a backend
1. Create a Supabase project.
2. Copy `.env.example` to `.env` and fill in the project URL and anon key.
3. Run `supabase/schema.sql` in the Supabase SQL Editor.
4. Enable Realtime for `public.chat_messages`.
5. Configure secure server-side policies/functions before allowing public use.

## Important security warning
This is a starter prototype, **not ready for public deployment**. The SQL is an architectural scaffold. Do not expose it to public users as-is. The current client-side visitor ID is not an authenticated identity and can be spoofed. Before launch, implement trusted server-side matchmaking and message authorization, strict RLS policies, rate limiting, CAPTCHA/bot controls, report review, block enforcement, data retention/deletion, age gating, and a privacy policy/terms. Avoid collecting precise location or real names. Do not promise absolute anonymity.

## Next implementation milestones
- Harden matchmaking and message access with Edge Functions or a trusted API.
- Add presence/heartbeat and stale-room cleanup.
- Enforce block lists and moderation.
- Add localization (English/Bangla).
- Add automated tests and deploy to a hosting provider.
