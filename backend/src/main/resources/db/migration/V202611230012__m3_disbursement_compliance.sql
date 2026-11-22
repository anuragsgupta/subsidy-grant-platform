-- Milestone 3: disbursement, compliance evidence, flags and payment records.

CREATE TABLE IF NOT EXISTS public.disbursement_tranche (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL REFERENCES public.application(id) ON DELETE CASCADE,
    sequence INT NOT NULL,
    amount NUMERIC(15,2) NOT NULL CHECK (amount >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','RELEASED','PAID','CANCELLED')),
    scheduled_at TIMESTAMPTZ,
    treasury_reference VARCHAR(100),
    released_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    released_by UUID REFERENCES public.app_user(id),
    paid_by UUID REFERENCES public.app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(application_id, sequence)
);

CREATE TABLE IF NOT EXISTS public.compliance_milestone (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL REFERENCES public.application(id) ON DELETE CASCADE,
    tranche_id UUID REFERENCES public.disbursement_tranche(id) ON DELETE SET NULL,
    sequence INT NOT NULL,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    evidence_file_id UUID REFERENCES public.stored_file(id),
    due_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SUBMITTED','VERIFIED','REJECTED','OVERDUE')),
    submitted_at TIMESTAMPTZ,
    verified_at TIMESTAMPTZ,
    verified_by UUID REFERENCES public.app_user(id),
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(application_id, sequence)
);

CREATE TABLE IF NOT EXISTS public.compliance_flag (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL REFERENCES public.application(id) ON DELETE CASCADE,
    milestone_id UUID REFERENCES public.compliance_milestone(id) ON DELETE CASCADE,
    flag_type VARCHAR(30) NOT NULL CHECK (flag_type IN ('OVERDUE','EXTENDED','SUSPENDED','TERMINATED')),
    status VARCHAR(20) NOT NULL CHECK (status IN ('OPEN','RESOLVED','SUSPENDED','TERMINATED')),
    reason TEXT NOT NULL,
    original_due_at TIMESTAMPTZ,
    extended_due_at TIMESTAMPTZ,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    action_by UUID REFERENCES public.app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_overdue_flag_per_milestone_day
    ON public.compliance_flag(milestone_id, ((opened_at AT TIME ZONE 'UTC')::DATE))
    WHERE flag_type = 'OVERDUE';

CREATE TABLE IF NOT EXISTS public.payment_record (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tranche_id UUID NOT NULL UNIQUE REFERENCES public.disbursement_tranche(id) ON DELETE CASCADE,
    application_id UUID NOT NULL REFERENCES public.application(id) ON DELETE CASCADE,
    amount NUMERIC(15,2) NOT NULL,
    treasury_reference VARCHAR(100) NOT NULL,
    paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    entered_by UUID REFERENCES public.app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tranche_application ON public.disbursement_tranche(application_id, sequence);
CREATE INDEX IF NOT EXISTS idx_milestone_due_status ON public.compliance_milestone(due_at, status);
CREATE INDEX IF NOT EXISTS idx_milestone_application ON public.compliance_milestone(application_id, sequence);
CREATE INDEX IF NOT EXISTS idx_compliance_flag_application_status ON public.compliance_flag(application_id, status);
CREATE INDEX IF NOT EXISTS idx_payment_application ON public.payment_record(application_id, paid_at);

-- Default milestone templates for existing seed schemes: 100% at approval + compliance review 90 days later.
INSERT INTO public.milestone_template (id, scheme_id, sequence, name, description, tranche_percentage, due_days)
SELECT gen_random_uuid(), s.id, 1, 'Utilization evidence',
       'Submit evidence of grant utilization', 100.00, 90
FROM public.scheme s
WHERE s.status = 'OPEN'
ON CONFLICT DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.disbursement_tranche TO gsdts_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_milestone TO gsdts_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.compliance_flag TO gsdts_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_record TO gsdts_app;
