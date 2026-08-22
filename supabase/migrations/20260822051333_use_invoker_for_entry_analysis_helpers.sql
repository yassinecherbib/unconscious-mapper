-- These two helpers only update the caller's own entry.  Keep them invoker
-- functions so RLS remains the enforcement boundary; only finalize_entry_analysis
-- needs SECURITY DEFINER because it increments protected profile counters.

alter function public.store_entry_analysis_failure(uuid, uuid, jsonb) security invoker;
alter function public.attach_entry_integration_risk(uuid, uuid, jsonb) security invoker;
