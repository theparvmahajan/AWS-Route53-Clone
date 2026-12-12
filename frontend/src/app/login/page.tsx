'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import Image from "next/image";

const field = 'block w-full h-10 px-3 text-[15px] bg-white text-[#16191f] border border-[#879596] rounded-md focus:outline-none focus:border-[#0972d3] focus:ring-1 focus:ring-[#0972d3]';
const label = 'block text-sm font-bold mb-1.5';

export default function LoginPage() {
  const { login, user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ account: '', username: '', password: '' });
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (!authLoading && user) router.push('/hosted-zones'); }, [user, authLoading, router]);
  useEffect(() => {
    // one-time message left by sign-out or an expired session, and the remembered account
    setNotice(sessionStorage.getItem('flash') ?? '');
    sessionStorage.removeItem('flash');
    const saved = localStorage.getItem('rememberedAccount');
    if (saved) { setForm((f) => ({ ...f, account: saved })); setRemember(true); }
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await login(form.username.trim(), form.password, form.account);
      if (remember && form.account.trim()) localStorage.setItem('rememberedAccount', form.account.trim());
      else localStorage.removeItem('rememberedAccount');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed. Check your credentials and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col bg-white text-[#16191f]">
      <header className="px-8 py-5">
  <Image
    src="/aws-logo.svg.png"
    alt="Amazon Web Services"
    width={75}
    height={48}
    priority
    className="h-10 w-auto object-contain"
  />
</header>

      <div className="flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-[980px] grid md:grid-cols-[430px_1fr] rounded-lg overflow-hidden border border-[#d5dbdb] shadow-[0_2px_12px_rgba(0,28,36,.1)]">
          <section className="p-8">
            <h1 className="text-[28px] leading-9 font-bold">Sign in</h1>
            <p className="mt-1 mb-6 text-sm text-[#545b64]">IAM user</p>

            {notice && <div role="status" className="mb-5 px-3 py-2.5 text-sm border border-[#1d8102] border-l-4 rounded bg-[#f2fcf3]">✔ {notice}</div>}
            {error && <div role="alert" className="mb-5 px-3 py-2.5 text-sm border border-[#d13212] border-l-4 rounded bg-[#fff8f6] text-[#7d1d0f]">{error}</div>}

            <form onSubmit={submit} className="space-y-4">
              <div>
                <label htmlFor="account" className={label}>Account ID (12 digits) or account alias</label>
                <input id="account" className={field} value={123456789123} onChange={(e) => setForm({ ...form, account: e.target.value })} />
              </div>
              <div>
                <label htmlFor="username" className={label}>IAM user name</label>
                <input id="username" className={field} value={form.username} autoComplete="username" autoFocus required onChange={(e) => setForm({ ...form, username: e.target.value })} />
              </div>
              <div>
                <label htmlFor="password" className={label}>Password</label>
                <div className="relative">
                  <input id="password" className={`${field} !pr-11`} type={showPassword ? 'text' : 'password'} value={form.password} autoComplete="current-password" required
                    onChange={(e) => setForm({ ...form, password: e.target.value })} />
                  <button type="button" className="absolute inset-y-0 right-0 w-11 grid place-items-center text-[#545b64] hover:text-[#16191f]" onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="w-4 h-4" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember this account
              </label>
              <button type="submit" disabled={busy} className="w-full h-10 rounded-full bg-[#0972d3] text-white font-bold hover:enabled:bg-[#033160] disabled:opacity-60">
                {busy ? 'Signing in…' : 'Sign in'}
              </button>
            </form>

            <div className="mt-6 px-3 py-2.5 rounded bg-[#f2f3f3] text-xs text-[#545b64]">
              <b className="text-[#16191f]">Demo access</b> —  user <code className="font-bold">admin</code> · password <code className="font-bold">admin123</code>
            </div>

            <div className="mt-6 flex items-center gap-3 text-sm text-[#545b64]"><hr className="flex-1 border-[#d5dbdb]" />New to AWS?<hr className="flex-1 border-[#d5dbdb]" /></div>
            <a href="" target="_blank" rel="noreferrer"
              className="mt-4 flex h-10 items-center justify-center rounded-full border border-[#0972d3] text-[#0972d3] font-bold hover:bg-[#f2f8fd]">Create a new AWS account</a>
          </section>

          <aside className="hidden md:flex flex-col justify-end p-10 text-white bg-gradient-to-br from-[#161d26] via-[#1b2a5a] to-[#6b2c91]">
            <h2 className="text-[28px] leading-9 font-bold">Amazon Route 53</h2>
            <p className="mt-3 text-lg text-[#d5dbdb]">A highly available and scalable cloud Domain Name System (DNS) web service. Manage hosted zones and DNS records in one place.</p>
          </aside>
        </div>
      </div>

      <footer className="px-6 py-5 text-center text-xs text-[#687078]">
        <span className="mr-4">Terms of Use</span><span className="mr-4">Privacy Policy</span>© 1996-{new Date().getFullYear()}, Amazon Web Services, Inc. or its affiliates.
      </footer>
    </main>
  );
}
