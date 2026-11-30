import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { QueryState } from '../../../components/states/QueryState';
import { ApiError } from '../../../services/api-client';
import { CATEGORIES, GENDERS, isAadhaar, label, maskAadhaar, portalApi, useMyProfile } from '../api';
import type { Beneficiary, BeneficiaryInput } from '../api';
import { Heading, Panel, errMsg } from '../ui';

const TEXT = ['fullName', 'identityReference', 'phone', 'email', 'address', 'regionCode', 'dateOfBirth', 'gender', 'socialCategory', 'annualIncome', 'landHoldingAcres', 'houseAreaSqft'] as const;
type Form = Record<(typeof TEXT)[number], string> & { isDisabled: boolean; beneficiaryType: string };
const toForm = (b: Beneficiary | null): Form => ({
  ...(Object.fromEntries(TEXT.map((k) => [k, b?.[k] == null ? '' : String(b[k])])) as Record<(typeof TEXT)[number], string>),
  isDisabled: b?.isDisabled ?? false, beneficiaryType: b?.beneficiaryType ?? 'INDIVIDUAL',
});
const num = (v: string) => (v === '' ? undefined : Number(v));
const toInput = (f: Form): BeneficiaryInput => ({
  beneficiaryType: f.beneficiaryType, fullName: f.fullName.trim(), identityReference: f.identityReference.replace(/\s/g, ''),
  phone: f.phone || undefined, email: f.email || undefined, address: f.address || undefined, regionCode: f.regionCode || undefined,
  dateOfBirth: f.dateOfBirth || undefined, gender: f.gender || undefined, socialCategory: f.socialCategory || undefined,
  annualIncome: num(f.annualIncome), landHoldingAcres: num(f.landHoldingAcres), houseAreaSqft: num(f.houseAreaSqft), isDisabled: f.isDisabled,
});

function ProfileForm({ profile }: { profile: Beneficiary | null }) {
  const client = useQueryClient();
  const regions = useQuery({ queryKey: ['bp', 'regions'], queryFn: portalApi.regions });
  const [editing, setEditing] = useState(profile === null);
  const [f, setF] = useState<Form>(() => toForm(profile));
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof Form, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  const save = useMutation({
    mutationFn: () => (profile ? portalApi.update(profile.id, toInput(f)) : portalApi.create(toInput(f))),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ['bp'] }); toast.success('Profile saved'); setEditing(false); },
    onError: (e) => setErr(errMsg(e, 'Could not save profile.') + (e instanceof ApiError && e.fieldErrors ? ' ' + e.fieldErrors.map((x) => `${x.field}: ${x.message}`).join('; ') : '')),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!isAadhaar(f.identityReference)) return setErr('Aadhaar number must be exactly 12 digits.');
    setErr(null); save.mutate();
  };

  if (!editing && profile) {
    const rows: [string, string][] = [['Full name', profile.fullName], ['Aadhaar number', maskAadhaar(profile.identityReference)], ['Phone', profile.phone ?? '—'], ['Email', profile.email ?? '—'],
      ['Address', profile.address ?? '—'], ['Region', profile.regionCode ?? '—'], ['Date of birth', profile.dateOfBirth ?? '—'], ['Gender', label(profile.gender)], ['Social category', label(profile.socialCategory)],
      ['Annual income', profile.annualIncome == null ? '—' : `₹${profile.annualIncome}`], ['Land holding (acres)', String(profile.landHoldingAcres ?? '—')], ['House area (sq ft)', String(profile.houseAreaSqft ?? '—')]];
    return <Panel><dl className="grid gap-4 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl><Button className="mt-6" onClick={() => setEditing(true)}>Edit profile</Button></Panel>;
  }

  const field = (k: (typeof TEXT)[number], text: string, props: Record<string, unknown> = {}) => (
    <label className="space-y-1 text-sm font-medium">{text}<Input value={f[k]} onChange={(e) => set(k, e.target.value)} {...props} /></label>
  );
  const select = (k: 'gender' | 'socialCategory', text: string, opts: readonly string[]) => (
    <label className="space-y-1 text-sm font-medium">{text}
      <select className="h-9 w-full rounded-md border bg-white px-3 text-sm" value={f[k]} onChange={(e) => set(k, e.target.value)}>
        <option value="">Select…</option>{opts.map((o) => <option key={o} value={o}>{label(o)}</option>)}
      </select></label>
  );
  return (
    <Panel>
      <form className="space-y-5" onSubmit={submit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          {field('fullName', 'Full name', { required: true, maxLength: 150 })}
          {field('identityReference', 'Aadhaar number', { inputMode: 'numeric', placeholder: '12 digits', maxLength: 14 })}
          {field('phone', 'Phone', { maxLength: 20 })}
          {field('email', 'Email', { type: 'email' })}
          <label className="space-y-1 text-sm font-medium sm:col-span-2">Address<Input value={f.address} onChange={(e) => set('address', e.target.value)} /></label>
          <label className="space-y-1 text-sm font-medium">Region code
            <select className="h-9 w-full rounded-md border bg-white px-3" value={f.regionCode} onChange={(e) => set('regionCode', e.target.value)}>
              <option value="">Select region</option>
              {regions.data?.map((r) => <option key={r.id} value={r.code}>{r.name} ({r.code})</option>)}
            </select></label>
          {field('dateOfBirth', 'Date of birth', { type: 'date' })}
          {select('gender', 'Gender', GENDERS)}
          {select('socialCategory', 'Social category', CATEGORIES)}
          {field('annualIncome', 'Annual income (₹)', { type: 'number', min: 0, step: '0.01' })}
          {field('landHoldingAcres', 'Land holding (acres)', { type: 'number', min: 0, step: '0.01' })}
          {field('houseAreaSqft', 'House area (sq ft)', { type: 'number', min: 0, step: '0.01' })}
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={f.isDisabled} onChange={(e) => set('isDisabled', e.target.checked)} />Person with disability</label>
        </div>
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <div className="flex gap-3"><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : profile ? 'Save changes' : 'Create profile'}</Button>
          {profile && <Button type="button" variant="outline" onClick={() => { setF(toForm(profile)); setEditing(false); }}>Cancel</Button>}</div>
      </form>
    </Panel>
  );
}

export default function ProfilePage() {
  const q = useMyProfile();
  return (
    <>
      <Heading title="My profile" hint="Your details drive eligibility scoring. Keep them accurate." />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={false} onRetry={() => void q.refetch()}>
        {q.isSuccess && <ProfileForm key={q.data?.id ?? 'new'} profile={q.data} />}
      </QueryState>
    </>
  );
}
