'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { RefreshCw, Search, Settings } from 'lucide-react';
import Shell from '@/components/Shell';
import { cx, Field, FormModal, Overlay, Pagination, Th, run, toggleSort, useDebounced, useShortcuts } from '@/components/ui';
import { api, DNSRecord, HostedZone, RECORD_TYPES, Sort } from '@/lib/api';

const PAGE_SIZE = 10;
const TABS = ['Records', 'DNSSEC signing', 'Hosted zone tags (0)'];
type Modal = 'editZone' | 'deleteZone' | 'deleteRecords' | { skipped: string[]; imported: number } | null;
const mock = () => toast('This action is not available in this clone.');

export default function ZoneDetailPage() {
  const { id: zoneId } = useParams<{ id: string }>();
  const router = useRouter();
  const [zone, setZone] = useState<HostedZone | null>(null);
  const [records, setRecords] = useState<DNSRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const query = useDebounced(search);
  const [type, setType] = useState('');
  const [alias, setAlias] = useState('');
  const [sort, setSort] = useState<Sort>({ by: 'name', dir: 'asc' });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [tab, setTab] = useState(0);
  const [modal, setModal] = useState<Modal>(null);
  const [text, setText] = useState('');

  const loadZone = useCallback(() => { api.zones.get(zoneId).then(setZone).catch((e) => toast.error(e.message)); }, [zoneId]);
  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.records.list(zoneId, { search: query, type, alias, page, page_size: PAGE_SIZE, sort: sort.by, order: sort.dir });
      setRecords(res.data);
      setTotal(res.total);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load records');
    } finally {
      setLoading(false);
    }
  }, [zoneId, query, type, alias, page, sort]);
  useEffect(loadZone, [loadZone]);
  useEffect(() => { loadRecords(); }, [loadRecords]);

  const refresh = () => { setSelected([]); loadRecords(); loadZone(); };
  const finish = (ok: boolean) => { if (ok) { setModal(null); refresh(); } };
  const onSort = (f: string) => { setSort((s) => toggleSort(s, f)); setPage(1); };
  const filter = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => { set(e.target.value); setPage(1); };
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allOnPage = records.length > 0 && records.every((r) => selected.includes(r.id));
  const goCreate = () => router.push(`/hosted-zones/${zoneId}/create-record`);

  const importFile = async (file: File) => {
    try {
      const res = await api.records.importZoneFile(zoneId, await file.text());
      toast[res.imported ? 'success' : 'error'](`Imported ${res.imported} record(s)${res.skipped.length ? `, skipped ${res.skipped.length}` : ''}`);
      if (res.skipped.length) setModal(res);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
    }
  };
  const exportAs = (format: 'json' | 'bind') => zone && api.records.export(zoneId, zone.name, format).catch((e) => toast.error(e.message));

  useShortcuts(modal ? {} : { '/': () => document.getElementById('filter')?.focus(), c: goCreate, r: refresh });

  return (
    <Shell>
      <div className="text-xs text-aws-muted mb-3">
        <Link href="/hosted-zones" className="text-aws-link">Route 53</Link> <span className="mx-1.5">›</span>{' '}
        <Link href="/hosted-zones" className="text-aws-link">Hosted zones</Link> <span className="mx-1.5">›</span> {zone?.name}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="flex items-center gap-3 text-[28px] leading-8 font-bold">
          {zone && <span className="px-2.5 py-0.5 rounded-full bg-aws-link text-white text-sm font-bold">{zone.type}</span>}
          {zone?.name}<span className="info !text-sm">Info</span>
        </h1>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={() => setModal('deleteZone')}>Delete zone</button>
          <button className="btn-secondary" onClick={mock}>Test record</button>
          <button className="btn-secondary" onClick={mock}>Configure query logging</button>
        </div>
      </div>

      <details className="panel mb-5 group">
        <summary className="flex items-center justify-between cursor-pointer list-none px-5 py-4 [&::-webkit-details-marker]:hidden">
          <span className="text-lg font-bold"><span className="text-[11px] mr-3 inline-block group-open:rotate-90">▶</span>Hosted zone details</span>
          <button className="btn-secondary" onClick={(e) => { e.preventDefault(); setText(zone?.comment ?? ''); setModal('editZone'); }}>Edit hosted zone</button>
        </summary>
        {zone && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4 px-5 pb-4 text-sm">
            <div><p className="font-bold text-aws-muted text-xs">Hosted zone name</p>{zone.name}</div>
            <div><p className="font-bold text-aws-muted text-xs">Type</p>{zone.type} hosted zone</div>
            <div><p className="font-bold text-aws-muted text-xs">Hosted zone ID</p><span className="font-mono text-xs">{zone.id}</span></div>
            <div><p className="font-bold text-aws-muted text-xs">Description</p>{zone.comment || '-'}</div>
            <div><p className="font-bold text-aws-muted text-xs">Record count</p>{zone.record_count}</div>
          </div>
        )}
      </details>

      <div className="flex border-b border-aws-line mb-5">
        {TABS.map((t, i) => (
          <button key={t} onClick={() => setTab(i)} className={cx('px-6 py-3 font-bold border-b-[3px] -mb-px', tab === i ? 'text-aws-link border-aws-link' : 'border-transparent hover:text-aws-link')}>
            {i === 0 ? `Records (${total})` : t}
          </button>
        ))}
      </div>

      {tab === 1 && <div className="panel p-6"><h2 className="text-lg font-bold mb-1">DNSSEC signing</h2><p className="text-aws-muted">DNSSEC signing is not enabled. Coming soon in this clone.</p></div>}
      {tab === 2 && <div className="panel p-6"><h2 className="text-lg font-bold mb-1">Hosted zone tags (0)</h2><p className="text-aws-muted">No tags are associated with this hosted zone.</p></div>}

      {tab === 0 && (
        <div className="panel">
          <div className="px-5 pt-4">
            <h2 className="text-lg font-bold">Records <span className="font-normal text-aws-muted">({total})</span><span className="info">Info</span></h2>
            <p className="text-xs text-aws-muted mb-3">Automatic mode is the current search behavior optimized for best filter results. <a className="text-aws-link cursor-pointer">To change modes go to settings.</a></p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-secondary btn-icon" onClick={refresh} title="Refresh (r)"><RefreshCw size={15} /></button>
              <button className="btn-secondary" disabled={!selected.length} onClick={() => setModal('deleteRecords')}>Delete record{selected.length > 1 ? 's' : ''}</button>
              <button className="btn-secondary" disabled={selected.length !== 1} onClick={() => router.push(`/hosted-zones/${zoneId}/edit-record/${selected[0]}`)}>Edit record</button>
              <label className="btn-secondary cursor-pointer">Import zone file
                <input type="file" accept=".zone,.txt,.db" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
              </label>
              <button className="btn-secondary" onClick={() => exportAs('bind')}>Export BIND</button>
              <button className="btn-secondary" onClick={() => exportAs('json')}>Export JSON</button>
              <button className="btn-primary" onClick={goCreate}>Create record</button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 px-5 py-3">
            <div className="relative flex-1 min-w-[260px] max-w-xl">
              <Search size={15} className="absolute left-2.5 top-2 text-aws-muted" />
              <input id="filter" className="input-field !pl-8 italic" placeholder="Filter records by property or value" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            </div>
            <select className="input-field !w-36" value={type} onChange={filter(setType)}>
              <option value="">Type</option>{[...RECORD_TYPES, 'SOA'].map((t) => <option key={t}>{t}</option>)}
            </select>
            <select className="input-field !w-44"><option>Routing policy</option><option>Simple</option></select>
            <select className="input-field !w-32" value={alias} onChange={filter(setAlias)}>
              <option value="">Alias</option><option value="true">Yes</option><option value="false">No</option>
            </select>
            <div className="ml-auto flex items-center gap-4">
              <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
              <Settings size={16} className="text-aws-muted" />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="aws-table">
              <thead><tr>
                <th className="w-10"><input type="checkbox" checked={allOnPage} aria-label="Select all" onChange={() => setSelected(allOnPage ? [] : records.map((r) => r.id))} /></th>
                <Th label="Record name" field="name" sort={sort} onSort={onSort} />
                <Th label="Type" field="type" sort={sort} onSort={onSort} />
                <Th label="Routing policy" sort={sort} onSort={onSort} />
                <Th label="Differentiator" sort={sort} onSort={onSort} />
                <Th label="Alias" sort={sort} onSort={onSort} />
                <Th label="Value/Route traffic to" field="value" sort={sort} onSort={onSort} />
                <Th label="TTL (seconds)" field="ttl" sort={sort} onSort={onSort} />
              </tr></thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id} className={selected.includes(r.id) ? 'selected' : ''} onClick={() => toggle(r.id)}>
                    <td><input type="checkbox" checked={selected.includes(r.id)} readOnly aria-label={`Select ${r.name}`} /></td>
                    <td>{r.name}</td><td>{r.type}</td><td>Simple</td><td>-</td><td>{r.alias ? 'Yes' : 'No'}</td>
                    <td className="whitespace-pre-line break-all max-w-[340px]">{r.value}</td>
                    <td>{r.alias ? '-' : r.ttl}</td>
                  </tr>
                ))}
                {!records.length && (
                  <tr><td colSpan={8} className="!py-10 text-center text-aws-muted">
                    {loading ? 'Loading…' : <><b className="block text-aws-text">No records</b>{query || type || alias ? 'No records match your filter.' : 'No records to display.'}</>}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal === 'editZone' && zone && (
        <FormModal title="Edit hosted zone" label="Save changes" onClose={() => setModal(null)}
          onSubmit={async () => finish(await run(() => api.zones.update(zone.id, { comment: text }), `Successfully updated hosted zone ${zone.name}`))}>
          <Field label="Hosted zone name"><input className="input-field" value={zone.name} disabled /></Field>
          <Field label="Description" hint="- optional"><textarea className="input-field" rows={3} maxLength={256} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        </FormModal>
      )}

      {modal === 'deleteZone' && zone && (
        <FormModal title={`Delete ${zone.name}`} label="Delete" busyLabel="Deleting…" disabled={text !== 'delete'} onClose={() => setModal(null)}
          onSubmit={async () => { if (await run(() => api.zones.remove(zone.id), `Successfully deleted hosted zone ${zone.name}`)) router.push('/hosted-zones'); }}>
          <p>This hosted zone and its <b>{zone.record_count}</b> records will be permanently deleted. To confirm deletion, type <i>delete</i> in the field.</p>
          <input className="input-field" placeholder="delete" value={text} onChange={(e) => setText(e.target.value)} />
        </FormModal>
      )}

      {modal === 'deleteRecords' && (
        <FormModal size="sm" title={`Delete record${selected.length > 1 ? 's' : ''}?`} label="Delete" busyLabel="Deleting…" onClose={() => setModal(null)}
          onSubmit={async () => finish(await run(() => api.records.bulkRemove(zoneId, selected), `Successfully deleted ${selected.length} record${selected.length > 1 ? 's' : ''}`))}>
          <p>Are you sure you want to delete the {selected.length} selected record{selected.length > 1 ? 's' : ''}? This cannot be undone. The default NS and SOA records can't be deleted.</p>
        </FormModal>
      )}

      {modal && typeof modal === 'object' && (
        <Overlay title="Import summary" onClose={() => setModal(null)} footer={<button className="btn-primary" onClick={() => setModal(null)}>Close</button>}>
          <div className="modal-body">
            <p>Imported <b>{modal.imported}</b> record(s). <b>{modal.skipped.length}</b> skipped:</p>
            <ul className="list-disc pl-5 text-xs font-mono max-h-48 overflow-auto">{modal.skipped.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        </Overlay>
      )}
    </Shell>
  );
}
