-- Officer remark for flag actions (EXTEND / SUSPEND / TERMINATE), kept apart from the original overdue reason.
ALTER TABLE public.compliance_flag ADD COLUMN IF NOT EXISTS action_remark TEXT;

-- Demo: the SBDG scheme pays in three stages (40/30/30) instead of one 100% tranche.
-- Only touches templates while no tranche has been generated from them.
DELETE FROM public.milestone_template
WHERE scheme_id = '10000000-0000-4000-8000-000000000001'
  AND NOT EXISTS (SELECT 1 FROM public.disbursement_tranche);

INSERT INTO public.milestone_template (id, scheme_id, sequence, name, description, tranche_percentage, due_days)
SELECT gen_random_uuid(), '10000000-0000-4000-8000-000000000001', v.seq, v.name, v.descr, v.pct, v.days
FROM (VALUES
  (1, 'Initial setup evidence',  'Proof the grant was used to start the project',   40.00, 30),
  (2, 'Mid-term progress',       'Photos and invoices showing progress',            30.00, 60),
  (3, 'Completion report',       'Final utilization and completion evidence',       30.00, 90)
) AS v(seq, name, descr, pct, days)
WHERE NOT EXISTS (SELECT 1 FROM public.milestone_template WHERE scheme_id = '10000000-0000-4000-8000-000000000001');
