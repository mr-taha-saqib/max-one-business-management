import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-2xl">Page not found <span lang="pl" className="block text-lg font-normal text-muted">Nie znaleziono strony</span></h1>
        <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-lg bg-brand px-4 font-medium text-brand-ink">Holdwise</Link>
      </div>
    </main>
  );
}
