import type { Metadata } from 'next';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/context/AuthContext';
import './globals.css';

export const metadata: Metadata = {
  title: 'Route 53 Management Console',
  description: 'A full-stack clone of the AWS Route 53 console.',
};

const bar = (color: string) => ({ style: { borderLeft: `4px solid ${color}` } });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try { const saved = localStorage.getItem('theme'); const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches; document.documentElement.classList.toggle('dark', dark); } catch (_) {}` }} />
      </head>
      <body>
        <AuthProvider>
          {children}
          <Toaster position="top-right" containerStyle={{ top: 58, right: 24 }} toastOptions={{
            duration: 5000, style: { fontSize: '15px', borderRadius: '2px', maxWidth: '420px', color: 'var(--text)', background: 'var(--panel)' },
            success: bar('#1D8102'), error: bar('#D13212'),
          }} />
        </AuthProvider>
      </body>
    </html>
  );
}
