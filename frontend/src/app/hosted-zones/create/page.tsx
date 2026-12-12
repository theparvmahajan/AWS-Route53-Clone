'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Shell from '@/components/Shell';
import { cx, Field, run } from '@/components/ui';
import { api, ZoneType } from '@/lib/api';

const TYPES: [ZoneType, string][] = [
  ['Public', 'A public hosted zone determines how traffic is routed on the internet.'],
  ['Private', 'A private hosted zone determines how traffic is routed within an Amazon VPC.'],
];

export default function CreateHostedZonePage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', comment: '', type: 'Public' as ZoneType });
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await run(() => api.zones.create(form), `Successfully created hosted zone ${form.name}`);
    setBusy(false);
    if (ok) router.push('/hosted-zones');
  };

  return (
    <Shell>
      <div className="text-xs text-aws-muted mb-3">
        <Link href="/hosted-zones" className="text-aws-link">Route 53</Link> <span className="mx-1.5">›</span>{' '}
        <Link href="/hosted-zones" className="text-aws-link">Hosted zones</Link> <span className="mx-1.5">›</span> Create hosted zone
      </div>
      <h1 className="text-[28px] leading-8 font-bold mb-4">Create hosted zone<span className="info !text-sm">Info</span></h1>
      <form onSubmit={submit} className="max-w-4xl">
        <div className="panel">
          <div className="bg-aws-panel2 px-6 py-4">
            <h2 className="text-lg font-bold">Hosted zone configuration</h2>
            <p className="text-sm text-aws-muted">A hosted zone is a container that holds information about how you want to route traffic for a domain, such as example.com, and its subdomains.</p>
          </div>
          <div className="p-6 space-y-6">
            <Field label="Domain name" hint="Info">
              <p className="text-xs text-aws-muted mb-1">This is the name of the domain that you want to route traffic for.</p>
              <input className="input-field max-w-xl" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <p className="text-xs text-aws-muted mt-1">Valid characters: a-z, 0-9, ! &quot; # $ % &amp; &apos; ( ) * + , - / : ; &lt; = &gt; ? @ [ \ ] ^ _ ` {'{'} | {'}'} . ~</p>
            </Field>
            <Field label="Description - optional" hint="Info">
              <p className="text-xs text-aws-muted mb-1">This value lets you distinguish hosted zones that have the same name.</p>
              <textarea className="input-field max-w-xl" rows={4} maxLength={256} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
              <p className="text-xs text-aws-muted mt-1">The description can have up to 256 characters. {form.comment.length}/256</p>
            </Field>
            <Field label="Type" hint="Info">
              <p className="text-xs text-aws-muted mb-2">The type indicates whether you want to route traffic on the internet or in an Amazon VPC.</p>
              <div className="grid sm:grid-cols-2 gap-4 max-w-xl">
                {TYPES.map(([t, text]) => (
                  <label key={t} className={cx('flex gap-2 p-3 border cursor-pointer', form.type === t ? 'border-aws-link bg-aws-hover' : 'border-aws-line')}>
                    <input type="radio" className="mt-1" checked={form.type === t} onChange={() => setForm({ ...form, type: t })} />
                    <span><b className="block font-normal">{t} hosted zone</b><span className="text-xs text-aws-muted">{text}</span></span>
                  </label>
                ))}
              </div>
            </Field>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 mt-5">
          <button type="button" className="px-4 font-bold text-aws-muted" onClick={() => router.push('/hosted-zones')}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create hosted zone'}</button>
        </div>
      </form>
    </Shell>
  );
}
