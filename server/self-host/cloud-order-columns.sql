-- Columns upstream added to tokentracker_cloud_orders after the waffo
-- migrations, in 20261106014534_cloud-checkout-recovery.sql and
-- 20261117090000_cloud-order-cancellation.sql. The self-hosted backend never
-- runs a checkout, but tokentracker-billing lists a user's orders with these
-- columns, so an instance installed without them answered every account read
-- with a 503 and the dashboard could not show the free membership.
--
-- Only the columns come across, with upstream's definitions. The checkout
-- machinery in those migrations (the operations table, transaction markers,
-- cancellation RPCs and guards) has nothing to do while checkout is disabled.
-- IF NOT EXISTS keeps the step safe on an instance that already has one of
-- them from a migration of its own.
ALTER TABLE public.tokentracker_cloud_orders
  ADD COLUMN IF NOT EXISTS provider_checkout_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS checkout_started boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS checkout_tracking_uncertain boolean NOT NULL DEFAULT false;
