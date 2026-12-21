import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h2 className="text-lg font-semibold">Not found</h2>
      <p className="mt-1 text-sm text-muted-foreground">It doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <Link href="/overview" className="mt-4 inline-block text-sm text-primary hover:underline">Back to overview</Link>
    </div>
  );
}
