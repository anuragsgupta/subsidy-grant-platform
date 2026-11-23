-- Beneficiary house area + HOUSE_AREA criterion attribute + seeded criteria so every scheme has real rules.
ALTER TABLE public.beneficiary ADD COLUMN IF NOT EXISTS house_area_sqft NUMERIC(10,2);

-- The attribute CHECK was created unnamed; find it by content and recreate with HOUSE_AREA.
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'public.scheme_criterion'::regclass AND contype = 'c'
             AND pg_get_constraintdef(oid) LIKE '%LAND_HOLDING%'
  LOOP
    EXECUTE format('ALTER TABLE public.scheme_criterion DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE public.scheme_criterion ADD CONSTRAINT scheme_criterion_attribute_check
  CHECK (attribute IN ('AGE','ANNUAL_INCOME','LAND_HOLDING','GENDER','SOCIAL_CATEGORY',
                       'IS_DISABLED','BENEFICIARY_TYPE','REGION','HOUSE_AREA'));

-- Non-mandatory on scheme 1 and scheme 2 (except income) so existing demo submissions are not auto-rejected.
INSERT INTO public.scheme_criterion (id, scheme_id, attribute, operator, threshold, weight, mandatory, description)
VALUES
 ('50000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','LAND_HOLDING','LTE','5',20,FALSE,'Land holding is 5 acres or less'),
 ('50000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','HOUSE_AREA','LTE','1200',20,FALSE,'House area is 1200 sq ft or less'),
 ('50000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000002','ANNUAL_INCOME','LTE','800000',40,TRUE,'Annual income is within the education grant limit'),
 ('50000000-0000-4000-8000-000000000006','10000000-0000-4000-8000-000000000002','AGE','BETWEEN','5,30',30,FALSE,'Age is between 5 and 30'),
 ('50000000-0000-4000-8000-000000000007','10000000-0000-4000-8000-000000000002','SOCIAL_CATEGORY','IN','EWS,SC,ST,OBC',30,FALSE,'Priority social category')
ON CONFLICT (id) DO NOTHING;
