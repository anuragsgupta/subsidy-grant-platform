-- Milestone 2: scoring, verification routing, decisions and escalation.
ALTER TABLE public.application
    ADD COLUMN IF NOT EXISTS eligibility_score INT,
    ADD COLUMN IF NOT EXISTS risk_tier VARCHAR(10),
    ADD COLUMN IF NOT EXISTS verification_level VARCHAR(20),
    ADD COLUMN IF NOT EXISTS pending_since TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS escalation_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS decision_comment TEXT,
    ADD COLUMN IF NOT EXISTS acted_by UUID REFERENCES public.app_user(id);

ALTER TABLE public.application
    ADD CONSTRAINT chk_application_score CHECK (eligibility_score IS NULL OR eligibility_score BETWEEN 0 AND 100),
    ADD CONSTRAINT chk_application_risk_tier CHECK (risk_tier IS NULL OR risk_tier IN ('LOW','MEDIUM','HIGH')),
    ADD CONSTRAINT chk_application_verification_level CHECK
        (verification_level IS NULL OR verification_level IN ('FIELD','DISTRICT','FINANCE'));

CREATE INDEX IF NOT EXISTS idx_application_pending_since
    ON public.application(status, pending_since);

CREATE UNIQUE INDEX IF NOT EXISTS uq_application_active_beneficiary_scheme
    ON public.application(beneficiary_id, scheme_id)
    WHERE status NOT IN ('REJECTED', 'COMPLETED');

CREATE TABLE IF NOT EXISTS public.application_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL REFERENCES public.application(id) ON DELETE CASCADE,
    from_status VARCHAR(30),
    to_status VARCHAR(30) NOT NULL,
    actor_id UUID REFERENCES public.app_user(id),
    action VARCHAR(30) NOT NULL,
    comment TEXT,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_application_status_history_application
    ON public.application_status_history(application_id, occurred_at);

INSERT INTO public.system_setting (key, value, value_type, description)
VALUES ('workflow.escalationDays', '7', 'INT', 'Days an application may remain pending before escalation')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.beneficiary
    (id, beneficiary_type, full_name, identity_reference, email, phone, address, region_code,
     date_of_birth, annual_income, land_holding_acres, gender, social_category, is_disabled)
VALUES
    ('30000000-0000-4000-8000-000000000003', 'INDIVIDUAL', 'Synthetic Beneficiary Three',
     'M2-BEN-003', 'synthetic3@example.test', '9000000003', 'Synthetic address 3', 'MP-VID',
     '1992-04-15', 180000.00, 1.500, 'FEMALE', 'EWS', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.scheme
    (id, name, code, description, start_date, end_date, min_grant_amount, max_grant_amount, status)
VALUES
    ('10000000-0000-4000-8000-000000000002', 'Synthetic Education Grant', 'SEG-2026',
     'Synthetic development dataset scheme.', '2026-01-01', '2027-12-31',
     5000.00, 250000.00, 'OPEN')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.scheme_criterion
    (id, scheme_id, attribute, operator, threshold, weight, mandatory, description)
VALUES
    ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
     'ANNUAL_INCOME', 'LTE', '250000.00', 60, TRUE, 'Annual income is within the grant limit'),
    ('50000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001',
     'SOCIAL_CATEGORY', 'IN', 'EWS,SC,ST', 40, FALSE, 'Priority social category')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.application
    (id, reference_no, beneficiary_id, scheme_id, requested_amount, status, submitted_at,
     eligibility_score, risk_tier, verification_level, pending_since)
VALUES
    ('40000000-0000-4000-8000-000000000003', 'M2-LOW-0003',
     '30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001',
     25000.00, 'UNDER_REVIEW', NOW(), 100, 'LOW', 'FIELD', NOW()),
    ('40000000-0000-4000-8000-000000000004', 'M2-MEDIUM-0004',
     '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002',
     100000.00, 'UNDER_REVIEW', NOW(), 60, 'MEDIUM', 'DISTRICT', NOW()),
    ('40000000-0000-4000-8000-000000000005', 'M2-HIGH-0005',
     '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002',
     225000.00, 'UNDER_REVIEW', NOW(), 40, 'HIGH', 'FINANCE', NOW())
ON CONFLICT (id) DO NOTHING;

GRANT SELECT, INSERT, UPDATE ON public.application TO gsdts_app;
GRANT SELECT, INSERT ON public.application_status_history TO gsdts_app;
