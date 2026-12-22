# Phase 1 verification | 22 December 2026

The protected Vercel review alias uses the Masto webfront database jrvletkjhlivuyfqayku. No production promotion. This is the existing development project, shared by prior previews. Use only synthetic orders until launch approval. Older previews cannot create orders by direct table writes anymore.

## Restore and deployment

- Baseline 8d475b3 built from the webstore repository. Its one test passed. ESLint reported 43 errors and 8 warnings.
- Before applying schema changes, migration 20261222160239 copied the public tables, policies and signup function into restricted schema masto_pre_orders_20261222. It restored every public table into session-local temporary tables and compared both directions with EXCEPT ALL. This is an in-project data snapshot. It excludes Auth credentials, Storage objects and provider secrets. A separate disaster recovery environment remains untested.
- Migrations 20261222160333 and 20261222160352 are already applied. Do not rerun. For a rollback, stop new checkout submissions, preserve all new orders and reservations, restore the snapshot into a separate schema and reconcile later writes by order ID. Keep the restricted access policies. Deploy the last compatible checkout build before accepting new orders. Never roll back to guest table reads.
- The Supabase function send-order-notification validates an initial request using the checkout capability. Retries require a verified admin. Deploy it with gateway JWT verification disabled for guest requests. Store RESEND_API_KEY and MASTO_ORDER_FROM only in Supabase function secrets. Configure an approved test recipient in admin settings. Provider acceptance is distinct from delivery. Inspect the provider before retrying an uncertain send. The admin queue is the fallback when the browser closes before invoking the worker.

## Verification

- Supabase SQL regression in supabase/tests/reliable_orders.sql ran with rollback on empty development order tables. Includes two synthetic authenticated identities, anonymous and admin roles, invalid totals, forced item failure, retry, incorrect guest key, account isolation, stock exhaustion, double cancellation, email claim and admin retry. Run only on an empty isolated test store with a seeded admin, active variant and settings row.
- Simultaneous requests against one disposable 250 g variant produced one order, one out-of-stock response and zero remaining bags. Removed that test order and product. Compared all 18 original variant rows against the snapshot and found zero differences. No orders, lines or notification records remained.
- Anonymous inquiry insert passed and returned no readable inquiries. Anonymous read checks returned zero internal settings, coupon lists, profiles and roles. Catalogue returned six products and 18 variants.
- Chrome retained a 250 g bag through reload. Delivery total was NPR 1,050 and pickup total NPR 850. No live purchase or outbound email was initiated.
- Realtime publication contains orders, order_items and order_notifications. Signed-in two-browser reconnect, admin tab regression, full device coverage and actual email delivery remain open. The review alias does not protect the public database API. Add abuse controls before launch.

- Review build 81a0372 passed TypeScript, all 11 Vitest tests and Vite build. React tests use a mocked Supabase client and check double submission, pickup, guest and member receipts, and denial of false success. ESLint still reports 37 errors and 8 warnings.
