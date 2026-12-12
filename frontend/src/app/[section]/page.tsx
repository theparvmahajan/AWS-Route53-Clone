import Shell from '@/components/Shell';
import { NAV } from '@/lib/nav';

const PLACEHOLDERS = NAV.flatMap((g) =>
  g.items.filter(([, href]) => href !== '/hosted-zones').map(([label, href]) => ({ slug: href.slice(1), title: g.title ? `${g.title} – ${label}` : label })),
);

export const dynamicParams = false; // unknown paths are a 404
export const generateStaticParams = () => PLACEHOLDERS.map(({ slug }) => ({ section: slug }));

export default function ComingSoon({ params }: { params: { section: string } }) {
  const { title } = PLACEHOLDERS.find((p) => p.slug === params.section)!;
  return (
    <Shell>
      <div className="panel max-w-xl mx-auto mt-16 px-10 py-12 text-center">
        <h1 className="text-2xl font-bold mb-2">{title}</h1>
        <p className="text-aws-muted">Coming soon. This section is a placeholder in this Route 53 clone.</p>
      </div>
    </Shell>
  );
}
