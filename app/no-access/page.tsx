import { signOut } from "@/modules/auth/actions";
import { Button } from "@/components/ui/button";

export const metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">You don&apos;t have access yet</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account isn&apos;t an active member of any agency workspace. Ask an administrator to invite you or
          reactivate your membership.
        </p>
        <form action={signOut} className="mt-6">
          <Button variant="outline">Sign out</Button>
        </form>
      </div>
    </main>
  );
}
