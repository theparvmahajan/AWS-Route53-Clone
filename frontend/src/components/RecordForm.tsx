'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { Search, X } from 'lucide-react';
import Shell from './Shell';
import { Field, Toggle, cx, run } from './ui';
import { api, DNSRecord, HostedZone, RECORD_TYPES, RecordType } from '@/lib/api';

// ─── Per-type help and client-side checks for ONE value line (mirrors backend/app/records.py) ──
const HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.?$/i;
const host = (v: string) => v.length <= 254 && HOST.test(v);
const v4 = (v: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(v) && v.split('.').every((n) => +n <= 255);
const v6 = (v: string) => { const p = v.split(':'), g = (v.match(/::/g) ?? []).length; return /^[\da-f:]+$/i.test(v) && g <= 1 && p.every((x) => x.length <= 4) && (g ? p.length <= 8 : p.length === 8); };
const nums = (n: number) => (v: string) => { const p = v.split(' '); return p.length === n + 1 && p.slice(0, n).every((x) => /^\d+$/.test(x) && +x <= 65535) && host(p[n]); };

const TYPE_INFO: Record<RecordType, { label: string; ph: string; ok: (v: string) => boolean; err: string }> = {
  A: { label: 'A – Routes traffic to an IPv4 address and some AWS resources', ph: '192.0.2.235', ok: v4, err: 'Invalid IPv4 address. Expected e.g. 192.0.2.235' },
  AAAA: { label: 'AAAA – Routes traffic to an IPv6 address and some AWS resources', ph: '2001:db8::1', ok: v6, err: 'Invalid IPv6 address. Expected e.g. 2001:db8::1' },
  CAA: { label: 'CAA – Restricts CAs that can create SSL/TLS certifications for the domain', ph: '0 issue "letsencrypt.org"', ok: (v) => /^(0|128)\s+(issue|issuewild|iodef)\s+"[^"]+"$/.test(v), err: 'CAA format: <flag> <tag> "<value>", e.g. 0 issue "letsencrypt.org"' },
  CNAME: { label: 'CNAME – Routes traffic to another domain name and to some AWS resources', ph: 'www.example.com', ok: host, err: 'Invalid domain name (letters, digits, hyphens and dots only)' },
  MX: { label: 'MX – Routes traffic to mail servers', ph: '10 mail.example.com', ok: nums(1), err: 'MX format: <priority> <mail server>, e.g. 10 mail.example.com' },
  NS: { label: 'NS – Routes traffic to DNS servers', ph: 'ns1.example.com', ok: host, err: 'Invalid domain name' },
  PTR: { label: 'PTR – Maps an IP address to a domain name', ph: 'host.example.com', ok: host, err: 'Invalid domain name' },
  SRV: { label: 'SRV – Application-specific values that identify servers', ph: '10 5 5060 sip.example.com', ok: nums(3), err: 'SRV format: <priority> <weight> <port> <server>, e.g. 10 5 5060 sip.example.com' },
  TXT: { label: 'TXT – Used to verify email senders and for application-specific values', ph: '"v=spf1 -all"', ok: (v) => v.length <= 255, err: 'Each TXT value must be 255 characters or fewer' },
};
const ALIAS_TYPES = ['A', 'AAAA', 'CNAME'];
const SERVICES = ['Alias to Application and Classic Load Balancer', 'Alias to CloudFront distribution', 'Alias to S3 website endpoint', 'Alias to another record in this hosted zone'];
const REGIONS = ['US East (N. Virginia)', 'US East (Ohio)', 'US West (Oregon)', 'Europe (Ireland)', 'Asia Pacific (Mumbai)'];

interface Draft { name: string; type: string; alias: boolean; value: string; ttl: string; evaluate: boolean; service: string; region: string }
const blank = (): Draft => ({ name: '', type: 'A', alias: false, value: '', ttl: '300', evaluate: true, service: SERVICES[0], region: REGIONS[0] });
const lines = (v: string) => v.split('\n').map((l) => l.trim()).filter(Boolean);

function problem(d: Draft) {
  const ls = lines(d.value);
  if (!ls.length) return 'Value is required';
  if (d.type === 'CNAME' && ls.length > 1) return 'A CNAME record can have only one value';
  const info = TYPE_INFO[d.type as RecordType];
  const bad = ls.some((l) => !(d.alias ? host(l) : info ? info.ok(l) : true));
  return bad ? (d.alias ? 'Alias target must be a DNS name' : info?.err) : '';
}

const shortName = (name: string, zone: string) => (name === zone ? '' : name.endsWith(`.${zone}`) ? name.slice(0, -(zone.length + 1)) : name);
const select = 'input-field !h-9 appearance-auto';

function RecordFields({ d, zone, set }: { d: Draft; zone: string; set: (p: Partial<Draft>) => void }) {
  const err = d.value && problem(d);
  const canAlias = ALIAS_TYPES.includes(d.type);
  return (
    <div className="space-y-4 px-6 pb-5">
      <div className="grid md:grid-cols-2 gap-x-8 gap-y-4">
        <Field label="Record name">
          <div className="flex items-center gap-3">
            <input className="input-field !h-9 max-w-[16rem]" placeholder="subdomain" value={d.name} onChange={(e) => set({ name: e.target.value })} />
            <span>{zone}</span>
          </div>
          <p className="text-xs text-aws-muted mt-1">Keep blank to create a record for the root domain.</p>
        </Field>
        <Field label="Record type">
          <select className={select} value={d.type} onChange={(e) => set({ type: e.target.value, alias: ALIAS_TYPES.includes(e.target.value) && d.alias })}>
            {d.type === 'SOA' && <option>SOA</option>}
            {RECORD_TYPES.map((t) => <option key={t} value={t}>{TYPE_INFO[t].label}</option>)}
          </select>
        </Field>
      </div>

      <Toggle label="Alias" checked={d.alias} disabled={!canAlias} onChange={(alias) => set({ alias, value: '' })} />

      {d.alias ? (
        <>
          <Field label="Route traffic to">
            <div className="space-y-2">
              <select className={select} value={d.service} onChange={(e) => set({ service: e.target.value })}>{SERVICES.map((s) => <option key={s}>{s}</option>)}</select>
              {!d.service.includes('another record') && <select className={select} value={d.region} onChange={(e) => set({ region: e.target.value })}>{REGIONS.map((r) => <option key={r}>{r}</option>)}</select>}
              <div className="relative">
                <Search size={15} className="absolute left-2.5 top-3 text-aws-muted" />
                <input className="input-field !h-9 !px-8" placeholder="Choose endpoint" value={d.value} onChange={(e) => set({ value: e.target.value })} />
                {d.value && <button type="button" aria-label="Clear" className="absolute right-2.5 top-2.5" onClick={() => set({ value: '' })}><X size={16} /></button>}
              </div>
              {err && <p className="text-xs text-aws-error">⚠ {err}</p>}
            </div>
          </Field>
          <div className="grid md:grid-cols-2 gap-x-8 gap-y-4">
            <Field label="Routing policy"><select className={select}><option>Simple routing</option></select></Field>
            <Field label="Evaluate target health"><Toggle label={d.evaluate ? 'Yes' : 'No'} checked={d.evaluate} onChange={(evaluate) => set({ evaluate })} /></Field>
          </div>
        </>
      ) : (
        <>
          <Field label="Value">
            <textarea className={cx('input-field resize-y font-mono min-h-[110px]', err && '!border-aws-error')} placeholder={TYPE_INFO[d.type as RecordType]?.ph}
              value={d.value} onChange={(e) => set({ value: e.target.value })} />
            {err ? <p className="text-xs text-aws-error mt-1">⚠ {err}</p> : <p className="text-xs text-aws-muted mt-1">Enter multiple values on separate lines.</p>}
          </Field>
          <div className="grid md:grid-cols-2 gap-x-8 gap-y-4">
            <Field label="TTL (seconds)">
              <div className="flex gap-2">
                <input className="input-field !h-9 max-w-[16rem]" type="number" min={0} value={d.ttl} onChange={(e) => set({ ttl: e.target.value })} />
                {[['1m', 60], ['1h', 3600], ['1d', 86400]].map(([l, v]) => <button key={l} type="button" className="btn-secondary !h-9 !px-5" onClick={() => set({ ttl: String(v) })}>{l}</button>)}
              </div>
              <p className="text-xs text-aws-muted mt-1">Recommended values: 60 to 172800 (two days)</p>
            </Field>
            <Field label="Routing policy"><select className={select}><option>Simple routing</option></select></Field>
          </div>
        </>
      )}
    </div>
  );
}

/** Create (several records at once) or edit (one record) page, laid out like the Route 53 "Quick create record" form. */
export default function RecordForm({ zoneId, recordId }: { zoneId: string; recordId?: string }) {
  const router = useRouter();
  const [zone, setZone] = useState<HostedZone | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([blank()]);
  const [busy, setBusy] = useState(false);
  const editing = !!recordId;

  useEffect(() => {
    api.zones.get(zoneId).then(async (z) => {
      setZone(z);
      if (!recordId) return;
      const r: DNSRecord = await api.records.get(zoneId, recordId);
      setDrafts([{ ...blank(), name: shortName(r.name, z.name), type: r.type, alias: r.alias, value: r.value, ttl: String(r.ttl), evaluate: r.evaluate_health }]);
    }).catch((e) => toast.error(e.message));
  }, [zoneId, recordId]);

  const set = (i: number, p: Partial<Draft>) => setDrafts((ds) => ds.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const valid = drafts.every((d) => !problem(d));
  const back = () => router.push(`/hosted-zones/${zoneId}`);

  const submit = async () => {
    setBusy(true);
    const body = (d: Draft) => ({ name: d.name, type: d.type as RecordType, value: lines(d.value).join('\n'), ttl: parseInt(d.ttl) || 300, alias: d.alias, evaluate_health: d.alias && d.evaluate });
    const ok = editing
      ? await run(() => api.records.update(zoneId, recordId!, body(drafts[0])), 'Record updated successfully')
      : await run(async () => { for (const d of drafts) await api.records.create(zoneId, body(d)); }, `Successfully created ${drafts.length} record${drafts.length > 1 ? 's' : ''}`);
    setBusy(false);
    if (ok) back();
  };

  return (
    <Shell>
      <div className="text-xs text-aws-muted mb-3">
        <Link href="/hosted-zones" className="text-aws-link">Route 53</Link> <span className="mx-1.5">›</span>{' '}
        <Link href="/hosted-zones" className="text-aws-link">Hosted zones</Link> <span className="mx-1.5">›</span>{' '}
        <Link href={`/hosted-zones/${zoneId}`} className="text-aws-link">{zone?.name}</Link> <span className="mx-1.5">›</span> {editing ? 'Edit record' : 'Create record'}
      </div>
      <h1 className="text-[28px] leading-8 font-bold mb-4">{editing ? 'Edit record' : 'Quick create record'}<span className="info !text-sm">Info</span></h1>

      <div className="panel max-w-5xl">
        {zone && drafts.map((d, i) => (
          <div key={i} className={i ? 'border-t border-aws-line' : ''}>
            <div className="flex items-center justify-between px-6 py-4">
              <h2 className="font-bold"><span className="text-[10px] mr-2">▼</span>Record {i + 1}</h2>
              <button type="button" className="btn-secondary" disabled={editing || drafts.length === 1} onClick={() => setDrafts((ds) => ds.filter((_, j) => j !== i))}>Delete</button>
            </div>
            <RecordFields d={d} zone={zone.name} set={(p) => set(i, p)} />
          </div>
        ))}
        {!editing && (
          <div className="flex justify-end px-6 py-4 border-t border-aws-line">
            <button type="button" className="btn-secondary" onClick={() => setDrafts((ds) => [...ds, blank()])}>Add another record</button>
          </div>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 max-w-5xl mt-5">
        <button type="button" className="px-4 font-bold text-aws-muted" onClick={back}>Cancel</button>
        <button type="button" className="btn-primary" disabled={busy || !valid} onClick={submit}>{busy ? 'Saving…' : editing ? 'Save' : 'Create records'}</button>
      </div>
    </Shell>
  );
}
