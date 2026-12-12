export const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'TXT', 'MX', 'NS', 'PTR', 'SRV', 'CAA'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];
export type AnyRecordType = RecordType | 'SOA'; // SOA only exists as the default record
export type ZoneType = 'Public' | 'Private';

export interface HostedZone {
  id: string; created_at: string; name: string; type: ZoneType; comment: string | null; record_count: number;
}
export interface DNSRecord {
  id: string; name: string; type: AnyRecordType; value: string; ttl: number; alias: boolean; evaluate_health: boolean;
}
export type RecordInput = Omit<DNSRecord, 'id' | 'type'> & { type: RecordType };
export type Sort = { by: string; dir: 'asc' | 'desc' };
export interface Page<T> { data: T[]; total: number; page: number; page_size: number }
export interface User { id: number; username: string }

export const DEFAULT_ACCOUNT = '1234-5678-9012';
export const getAccount = () => (typeof window === 'undefined' ? DEFAULT_ACCOUNT : localStorage.getItem('account') || DEFAULT_ACCOUNT);

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && !window.location.pathname.startsWith('/login')) {
    if (!path.startsWith('/auth/me')) sessionStorage.setItem('flash', 'Your session has expired. Sign in again.');
    window.location.href = '/login';
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  const detail = Array.isArray(data.detail) ? data.detail[0]?.msg : data.detail;
  if (!res.ok) throw new Error(typeof detail === 'string' ? detail : `Error ${res.status}`);
  return data;
}

/** Fetches a text file from the API and saves it in the browser. */
async function download(path: string, filename: string) {
  const res = await fetch(`/api${path}`, { credentials: 'include' });
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

const qs = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString();

export const api = {
  login: (username: string, password: string) => call('/auth/login', 'POST', { username, password }),
  logout: () => call('/auth/logout', 'POST'),
  me: () => call<User>('/auth/me'),

  zones: {
    list: (p: { search?: string; page: number; page_size: number; sort: string; order: string }) => call<Page<HostedZone>>(`/hosted-zones?${qs(p)}`),
    get: (id: string) => call<HostedZone>(`/hosted-zones/${id}`),
    create: (b: { name: string; type: ZoneType; comment: string }) => call<HostedZone>('/hosted-zones', 'POST', b),
    update: (id: string, b: { comment: string }) => call(`/hosted-zones/${id}`, 'PUT', b),
    remove: (id: string) => call(`/hosted-zones/${id}`, 'DELETE'),
  },

  records: {
    list: (zone: string, p: { search?: string; type?: string; alias?: string; page: number; page_size: number; sort: string; order: string }) =>
      call<Page<DNSRecord>>(`/hosted-zones/${zone}/records?${qs(p)}`),
    get: (zone: string, id: string) => call<DNSRecord>(`/hosted-zones/${zone}/records/${id}`),
    create: (zone: string, b: RecordInput) => call(`/hosted-zones/${zone}/records`, 'POST', b),
    update: (zone: string, id: string, b: RecordInput) => call(`/hosted-zones/${zone}/records/${id}`, 'PUT', b),
    remove: (zone: string, id: string) => call(`/hosted-zones/${zone}/records/${id}`, 'DELETE'),
    bulkRemove: (zone: string, ids: string[]) => call(`/hosted-zones/${zone}/records/bulk-delete`, 'POST', { ids }),
    importZoneFile: (zone: string, content: string) =>
      call<{ imported: number; skipped: string[] }>(`/hosted-zones/${zone}/records/import`, 'POST', { content }),
    export: (zone: string, zoneName: string, format: 'json' | 'bind') =>
      download(`/hosted-zones/${zone}/records/export?format=${format}`, `${zoneName}.${format === 'json' ? 'json' : 'zone'}`),
  },
};
