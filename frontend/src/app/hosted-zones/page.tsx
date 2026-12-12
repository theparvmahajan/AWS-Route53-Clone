'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { RefreshCw, Search, Settings } from 'lucide-react';
import Shell from '@/components/Shell';
import { Field, FormModal, Pagination, Th, run, toggleSort, useDebounced, useShortcuts } from '@/components/ui';
import { api, HostedZone, Sort } from '@/lib/api';

const PAGE_SIZE = 10;

export default function HostedZonesPage() {
  const router = useRouter();
  const [zones, setZones] = useState<HostedZone[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const query = useDebounced(search);
  const [sort, setSort] = useState<Sort>({ by: 'created_at', dir: 'desc' });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [modal, setModal] = useState<'edit' | 'delete' | null>(null);
  const [comment, setComment] = useState('');
  const [confirm, setConfirm] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.zones.list({ search: query, page, page_size: PAGE_SIZE, sort: sort.by, order: sort.dir });
      setZones(res.data);
      setTotal(res.total);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load hosted zones');
    } finally {
      setLoading(false);
    }
  }, [query, page, sort]);
  useEffect(() => { load(); }, [load]);

  const zone = zones.find((z) => z.id === selected);
  const open = (m: 'edit' | 'delete') => { setComment(zone?.comment ?? ''); setConfirm(''); setModal(m); };
  const finish = (ok: boolean) => { if (ok) { setModal(null); setSelected(null); load(); } };
  const onSort = (f: string) => { setSort((s) => toggleSort(s, f)); setPage(1); };

  useShortcuts(modal ? {} : {
    '/': () => document.getElementById('filter')?.focus(),
    c: () => router.push('/hosted-zones/create'),
    r: load,
  });

  return (
    <Shell>
      <div className="text-xs text-aws-muted mb-3">
        <Link href="/hosted-zones" className="text-aws-link">Route 53</Link> <span className="mx-1.5">›</span> Hosted zones
      </div>

      <div className="panel">
        <div className="flex flex-wrap justify-between gap-3 px-5 pt-4">
          <div>
            <h1 className="text-lg font-bold">Hosted zones <span className="font-normal text-aws-muted">({total})</span><span className="info">Info</span></h1>
            <p className="text-xs text-aws-muted">Automatic mode is the current search behavior optimized for best filter results. <a className="text-aws-link cursor-pointer">To change modes go to settings.</a></p>
          </div>
          <div className="flex items-start gap-2">
            <button className="btn-secondary btn-icon" onClick={load} title="Refresh (r)"><RefreshCw size={15} /></button>
            <button className="btn-secondary" disabled={!zone} onClick={() => router.push(`/hosted-zones/${selected}`)}>View details</button>
            <button className="btn-secondary" disabled={!zone} onClick={() => open('edit')}>Edit</button>
            <button className="btn-secondary" disabled={!zone} onClick={() => open('delete')}>Delete</button>
            <button className="btn-primary" onClick={() => router.push('/hosted-zones/create')}>Create hosted zone</button>
          </div>
        </div>

        <div className="flex items-center gap-4 px-5 py-3">
          <div className="relative w-full max-w-3xl">
            <Search size={15} className="absolute left-2.5 top-2 text-aws-muted" />
            <input id="filter" className="input-field !pl-8" placeholder="Filter hosted zones by property or value  ( / )" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <div className="ml-auto flex items-center gap-4">
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
            <Settings size={16} className="text-aws-muted" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="aws-table">
            <thead><tr>
              <th className="w-10" />
              <Th label="Hosted zone name" field="name" sort={sort} onSort={onSort} />
              <Th label="Type" field="type" sort={sort} onSort={onSort} />
              <Th label="Created by" sort={sort} onSort={onSort} />
              <Th label="Record count" field="record_count" sort={sort} onSort={onSort} />
              <Th label="Description" field="comment" sort={sort} onSort={onSort} />
              <Th label="Hosted zone ID" field="id" sort={sort} onSort={onSort} />
            </tr></thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.id} className={selected === z.id ? 'selected' : ''} onClick={() => setSelected(z.id)}>
                  <td><input type="radio" checked={selected === z.id} readOnly aria-label={`Select ${z.name}`} /></td>
                  <td><Link href={`/hosted-zones/${z.id}`} className="text-aws-link hover:underline" onClick={(e) => e.stopPropagation()}>{z.name}</Link></td>
                  <td>{z.type}</td>
                  <td>Route 53</td>
                  <td>{z.record_count}</td>
                  <td className="max-w-[220px] truncate">{z.comment || '-'}</td>
                  <td className="font-mono text-xs">{z.id}</td>
                </tr>
              ))}
              {!zones.length && (
                <tr><td colSpan={7} className="!py-10 text-center text-aws-muted">
                  {loading ? 'Loading…' : <><b className="block text-aws-text">No hosted zones</b>{query ? 'No hosted zones match your filter.' : 'No hosted zones to display.'}</>}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modal === 'edit' && zone && (
        <FormModal title="Edit hosted zone" label="Save changes" onClose={() => setModal(null)}
          onSubmit={async () => finish(await run(() => api.zones.update(zone.id, { comment }), `Successfully updated hosted zone ${zone.name}`))}>
          <Field label="Domain name"><input className="input-field" value={zone.name} disabled /></Field>
          <Field label="Description" hint="- optional">
            <textarea className="input-field" rows={3} maxLength={256} value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
        </FormModal>
      )}

      {modal === 'delete' && zone && (
        <FormModal title={`Delete ${zone.name}`} label="Delete" busyLabel="Deleting…" disabled={confirm !== 'delete'} onClose={() => setModal(null)}
          onSubmit={async () => finish(await run(() => api.zones.remove(zone.id), `Successfully deleted hosted zone ${zone.name}`))}>
          <p>
            This hosted zone and its <b>{zone.record_count}</b> record{zone.record_count !== 1 && 's'} will be permanently deleted. To confirm deletion, type <i>delete</i> in the field.
          </p>
          <input className="input-field" placeholder="delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </FormModal>
      )}
    </Shell>
  );
}
