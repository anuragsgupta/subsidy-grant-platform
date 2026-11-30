-- M4: indexes for lookups that run per request / per row.
-- compliance_milestone.tranche_id: DisbursementService resolves the milestone of every tranche it lists or releases.
CREATE INDEX IF NOT EXISTS idx_milestone_tranche ON public.compliance_milestone(tranche_id);
-- api_client.key_hash: ApiKeyAuthFilter looks the client up by key hash on every integration call.
CREATE INDEX IF NOT EXISTS idx_api_client_key_hash ON public.api_client(key_hash);
