alter function public.store_entry_analysis_failure(uuid, uuid, jsonb) security invoker;
alter function public.finalize_entry_analysis(uuid, uuid, jsonb) security invoker;
alter function public.attach_entry_integration_risk(uuid, uuid, jsonb) security invoker;
