-- Ensure submission eligibility is persisted exactly once per criterion.
CREATE UNIQUE INDEX IF NOT EXISTS uq_eligibility_result_application_criterion
    ON public.eligibility_result(application_id, criterion_id);

-- Keep escalation timestamps and pending timestamps indexed for scheduled jobs.
CREATE INDEX IF NOT EXISTS idx_application_escalation
    ON public.application(escalated_at, pending_since);
