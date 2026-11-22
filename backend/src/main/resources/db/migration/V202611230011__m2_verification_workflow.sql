-- Milestone 2 completion: spec-aligned application state machine (requirements §6.1),
-- regions + officer demo users, field reports, verification steps, file storage,
-- beneficiary documents and in-app notifications.
-- Forward-only; maps legacy statuses onto the new state machine.

-- ── Regions (demo: one state, three districts) ───────────────────────────────
INSERT INTO public.region (code, name, type, parent_id)
VALUES ('MP', 'Madhya Pradesh', 'STATE', NULL)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.region (code, name, type, parent_id)
SELECT d.code, d.name, 'DISTRICT', s.id
FROM (VALUES ('MP-BPL', 'Bhopal'), ('MP-VID', 'Vidisha'), ('MP-IND', 'Indore')) AS d(code, name)
CROSS JOIN public.region s
WHERE s.code = 'MP'
ON CONFLICT (code) DO NOTHING;

-- ── Officer / admin demo users (password: Officer123) ────────────────────────
INSERT INTO public.app_user (id, full_name, email, phone, username, password_hash, active)
VALUES
  ('21000000-0000-4000-8000-000000000001', 'Asha Admin',            'admin@gsdts.test',      '9100000001', 'admin',       '$2a$12$yfkt3zRaTS68syvTt3f9r.gjLeWuavatu2xEwDl8bj73d92XRke0a', TRUE),
  ('21000000-0000-4000-8000-000000000002', 'Farhan Field (Bhopal)', 'fo.bhopal@gsdts.test',  '9100000002', 'fo_bhopal',   '$2a$12$yfkt3zRaTS68syvTt3f9r.gjLeWuavatu2xEwDl8bj73d92XRke0a', TRUE),
  ('21000000-0000-4000-8000-000000000003', 'Fatima Field (Vidisha)','fo.vidisha@gsdts.test', '9100000003', 'fo_vidisha',  '$2a$12$yfkt3zRaTS68syvTt3f9r.gjLeWuavatu2xEwDl8bj73d92XRke0a', TRUE),
  ('21000000-0000-4000-8000-000000000004', 'Dev District (Bhopal)', 'do.bhopal@gsdts.test',  '9100000004', 'do_bhopal',   '$2a$12$yfkt3zRaTS68syvTt3f9r.gjLeWuavatu2xEwDl8bj73d92XRke0a', TRUE),
  ('21000000-0000-4000-8000-000000000005', 'Divya District (Bhopal 2)','do.bhopal2@gsdts.test','9100000005','do_bhopal2', '$2a$12$yfkt3zRaTS68syvTt3f9r.gjLeWuavatu2xEwDl8bj73d92XRke0a', TRUE),
  ('21000000-0000-4000-8000-000000000006', 'Dinesh District (Vidisha)','do.vidisha@gsdts.test','9100000006','do_vidisha','$2a$12$yfkt3zRaTS68syvTt3f9r.gjLeWuavatu2xEwDl8bj73d92XRke0a', TRUE),
  ('21000000-0000-4000-8000-000000000007', 'Deepa District (Vidisha 2)','do.vidisha2@gsdts.test','9100000007','do_vidisha2','$2a$12$yfkt3zRaTS68syvTt3f9r.gjLeWuavatu2xEwDl8bj73d92XRke0a', TRUE),
  ('21000000-0000-4000-8000-000000000008', 'Firoz Finance',          'finance@gsdts.test',    '9100000008', 'finance',     '$2a$12$yfkt3zRaTS68syvTt3f9r.gjLeWuavatu2xEwDl8bj73d92XRke0a', TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_role (user_id, role_id)
SELECT u.id, r.id
FROM (VALUES
  ('21000000-0000-4000-8000-000000000001'::uuid, 'ADMIN'),
  ('21000000-0000-4000-8000-000000000002'::uuid, 'FIELD_OFFICER'),
  ('21000000-0000-4000-8000-000000000003'::uuid, 'FIELD_OFFICER'),
  ('21000000-0000-4000-8000-000000000004'::uuid, 'DISTRICT_OFFICER'),
  ('21000000-0000-4000-8000-000000000005'::uuid, 'DISTRICT_OFFICER'),
  ('21000000-0000-4000-8000-000000000006'::uuid, 'DISTRICT_OFFICER'),
  ('21000000-0000-4000-8000-000000000007'::uuid, 'DISTRICT_OFFICER'),
  ('21000000-0000-4000-8000-000000000008'::uuid, 'FINANCE_APPROVER')
) AS m(user_id, role_name)
JOIN public.app_user u ON u.id = m.user_id
JOIN public.role r ON r.name = m.role_name
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO public.user_region (user_id, region_id)
SELECT m.user_id, r.id
FROM (VALUES
  ('21000000-0000-4000-8000-000000000002'::uuid, 'MP-BPL'),
  ('21000000-0000-4000-8000-000000000003'::uuid, 'MP-VID'),
  ('21000000-0000-4000-8000-000000000004'::uuid, 'MP-BPL'),
  ('21000000-0000-4000-8000-000000000005'::uuid, 'MP-BPL'),
  ('21000000-0000-4000-8000-000000000006'::uuid, 'MP-VID'),
  ('21000000-0000-4000-8000-000000000007'::uuid, 'MP-VID'),
  ('21000000-0000-4000-8000-000000000008'::uuid, 'MP')
) AS m(user_id, region_code)
JOIN public.region r ON r.code = m.region_code
ON CONFLICT (user_id, region_id) DO NOTHING;

-- ── Scheme budgets per district (needed for the approval budget check) ───────
INSERT INTO public.scheme_region_budget (scheme_id, region_id, allocated)
SELECT s.id, r.id, 5000000.00
FROM public.scheme s
CROSS JOIN public.region r
WHERE r.type = 'DISTRICT'
ON CONFLICT (scheme_id, region_id) DO NOTHING;

-- ── Application: new columns ─────────────────────────────────────────────────
ALTER TABLE public.application
    ADD COLUMN IF NOT EXISTS region_id                 BIGINT REFERENCES public.region(id),
    ADD COLUMN IF NOT EXISTS approved_amount           NUMERIC(14,2),
    ADD COLUMN IF NOT EXISTS assigned_field_officer_id UUID REFERENCES public.app_user(id),
    ADD COLUMN IF NOT EXISTS assigned_at               TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_public_remark        TEXT,
    ADD COLUMN IF NOT EXISTS budget_hold_resume_status VARCHAR(30),
    ADD COLUMN IF NOT EXISTS decided_at                TIMESTAMPTZ;

UPDATE public.application a
SET region_id = r.id
FROM public.beneficiary b
JOIN public.region r ON r.code = b.region_code
WHERE b.id = a.beneficiary_id AND a.region_id IS NULL;

-- ── Application: spec status set (§6.1) + DRAFT ──────────────────────────────
ALTER TABLE public.application DROP CONSTRAINT IF EXISTS application_status_check;
ALTER TABLE public.application DROP CONSTRAINT IF EXISTS chk_application_verification_level;
DROP INDEX IF EXISTS public.uq_application_active_beneficiary_scheme;

UPDATE public.application SET status = 'FIELD_PENDING'
WHERE status IN ('UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'ON_HOLD');
UPDATE public.application SET status = 'DISTRICT_REVIEW'
WHERE status IN ('FIELD_VERIFIED', 'DISTRICT_APPROVED');
UPDATE public.application SET status = 'FINANCE_REVIEW'
WHERE status IN ('FINANCE_APPROVED', 'DISBURSEMENT_IN_PROGRESS');
UPDATE public.application SET status = 'CLOSED' WHERE status = 'COMPLETED';

ALTER TABLE public.application
    ADD CONSTRAINT application_status_check CHECK (status IN (
        'DRAFT', 'SUBMITTED', 'AUTO_REJECTED', 'FIELD_PENDING', 'DISTRICT_REVIEW',
        'SECOND_REVIEW', 'FINANCE_REVIEW', 'BUDGET_HOLD', 'APPROVED', 'REJECTED',
        'CLOSED', 'TERMINATED')),
    ADD CONSTRAINT chk_application_resume_status CHECK
        (budget_hold_resume_status IS NULL OR budget_hold_resume_status IN ('FINANCE_REVIEW', 'APPROVED'));

ALTER TABLE public.application DROP COLUMN IF EXISTS verification_level;

CREATE UNIQUE INDEX IF NOT EXISTS uq_application_active_beneficiary_scheme
    ON public.application(beneficiary_id, scheme_id)
    WHERE status NOT IN ('AUTO_REJECTED', 'REJECTED', 'CLOSED', 'TERMINATED');

-- Legacy rows pending field verification get the district's field officer.
UPDATE public.application a
SET assigned_field_officer_id = ur.user_id, assigned_at = NOW()
FROM public.user_region ur
JOIN public.user_role uro ON uro.user_id = ur.user_id
JOIN public.role ro ON ro.id = uro.role_id AND ro.name = 'FIELD_OFFICER'
WHERE ur.region_id = a.region_id
  AND a.status IN ('FIELD_PENDING', 'DISTRICT_REVIEW')
  AND a.assigned_field_officer_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_application_status_region ON public.application(status, region_id);
CREATE INDEX IF NOT EXISTS idx_application_fo_status     ON public.application(assigned_field_officer_id, status);
CREATE INDEX IF NOT EXISTS idx_application_scheme_status ON public.application(scheme_id, status);

ALTER TABLE public.application_status_history
    ADD COLUMN IF NOT EXISTS actor_role    VARCHAR(30),
    ADD COLUMN IF NOT EXISTS public_remark TEXT;

UPDATE public.application_status_history SET from_status = 'FIELD_PENDING'
WHERE from_status IN ('UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'ON_HOLD');
UPDATE public.application_status_history SET to_status = 'FIELD_PENDING'
WHERE to_status IN ('UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'ON_HOLD');
UPDATE public.application_status_history SET from_status = 'DISTRICT_REVIEW'
WHERE from_status IN ('FIELD_VERIFIED', 'DISTRICT_APPROVED');
UPDATE public.application_status_history SET to_status = 'DISTRICT_REVIEW'
WHERE to_status IN ('FIELD_VERIFIED', 'DISTRICT_APPROVED');
UPDATE public.application_status_history SET from_status = 'FINANCE_REVIEW'
WHERE from_status IN ('FINANCE_APPROVED', 'DISBURSEMENT_IN_PROGRESS');
UPDATE public.application_status_history SET to_status = 'FINANCE_REVIEW'
WHERE to_status IN ('FINANCE_APPROVED', 'DISBURSEMENT_IN_PROGRESS');
UPDATE public.application_status_history SET from_status = 'CLOSED' WHERE from_status = 'COMPLETED';
UPDATE public.application_status_history SET to_status = 'CLOSED' WHERE to_status = 'COMPLETED';

-- ── Generic stored file (Supabase Storage or local disk) ─────────────────────
CREATE TABLE IF NOT EXISTS public.stored_file (
    id                UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    storage_provider  VARCHAR(20)   NOT NULL CHECK (storage_provider IN ('SUPABASE', 'LOCAL')),
    storage_key       VARCHAR(300)  NOT NULL UNIQUE,
    original_filename VARCHAR(255)  NOT NULL,
    content_type      VARCHAR(100)  NOT NULL,
    size_bytes        BIGINT        NOT NULL CHECK (size_bytes > 0),
    sha256            VARCHAR(64)   NOT NULL,
    uploaded_by       UUID          REFERENCES public.app_user(id),
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- ── Beneficiary documents (REQ-DOC-01) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.beneficiary_document (
    id             UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    beneficiary_id UUID         NOT NULL REFERENCES public.beneficiary(id) ON DELETE CASCADE,
    file_id        UUID         NOT NULL REFERENCES public.stored_file(id),
    document_type  VARCHAR(30)  NOT NULL CHECK (document_type IN
                       ('ID_PROOF', 'INCOME_PROOF', 'LAND_PROOF', 'BUSINESS_PROOF', 'BANK_PROOF', 'OTHER')),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_beneficiary_document_beneficiary ON public.beneficiary_document(beneficiary_id);

-- ── Field reports (REQ-VER-01) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.field_report (
    id                 UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id     UUID          NOT NULL REFERENCES public.application(id) ON DELETE CASCADE,
    report_no          INT           NOT NULL,
    field_officer_id   UUID          NOT NULL REFERENCES public.app_user(id),
    visit_date         DATE          NOT NULL,
    finding            VARCHAR(20)   NOT NULL CHECK (finding IN ('CONSISTENT', 'MINOR_MISMATCH', 'MAJOR_MISMATCH')),
    remarks            TEXT          NOT NULL,
    recommended_amount NUMERIC(14,2) NOT NULL CHECK (recommended_amount > 0),
    created_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_field_report_no UNIQUE (application_id, report_no)
);

CREATE TABLE IF NOT EXISTS public.field_report_photo (
    id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    field_report_id UUID        NOT NULL REFERENCES public.field_report(id) ON DELETE CASCADE,
    file_id         UUID        NOT NULL REFERENCES public.stored_file(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_field_report_photo_report ON public.field_report_photo(field_report_id);

-- ── Verification steps (REQ-VER-02) ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.verification_step (
    id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
    application_id  UUID          NOT NULL REFERENCES public.application(id) ON DELETE CASCADE,
    level           VARCHAR(20)   NOT NULL CHECK (level IN ('DISTRICT', 'SECOND_DISTRICT', 'FINANCE')),
    decision        VARCHAR(10)   NOT NULL CHECK (decision IN ('APPROVE', 'REJECT', 'RETURN')),
    officer_id      UUID          NOT NULL REFERENCES public.app_user(id),
    comment         TEXT,
    public_remark   TEXT,
    approved_amount NUMERIC(14,2),
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_verification_step_application ON public.verification_step(application_id, created_at);

-- ── In-app notifications (REQ-NTF-01, reminders) ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.notification (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID         REFERENCES public.app_user(id) ON DELETE CASCADE,
    target_role VARCHAR(30),
    region_id   BIGINT       REFERENCES public.region(id),
    type        VARCHAR(40)  NOT NULL,
    title       VARCHAR(200) NOT NULL,
    message     TEXT         NOT NULL,
    link        VARCHAR(300),
    dedupe_key  VARCHAR(200) UNIQUE,
    read_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_notification_target CHECK (user_id IS NOT NULL OR target_role IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_notification_user ON public.notification(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_role ON public.notification(target_role, created_at DESC);

INSERT INTO public.system_setting (key, value, value_type, description)
VALUES ('storage.maxFileBytes', '5242880', 'INT', 'Maximum upload size in bytes')
ON CONFLICT (key) DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.stored_file, public.beneficiary_document,
    public.field_report, public.field_report_photo, public.verification_step, public.notification TO gsdts_app;
