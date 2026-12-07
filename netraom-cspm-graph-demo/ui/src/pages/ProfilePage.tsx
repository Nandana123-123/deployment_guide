import { useMe } from "@/hooks/useMe";

export function ProfilePage() {
  const me = useMe();

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-2xl font-semibold">User profile</h1>
      {me.isLoading ? (
        <p className="text-sm text-[var(--muted)]">Loading…</p>
      ) : me.isError ? (
        <p className="text-sm text-[var(--muted)]">
          Sign in on the cloud deployment to view profile. Local dev uses the local API without Cognito.
        </p>
      ) : (
        <dl className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm">
          <div className="flex justify-between border-b border-[var(--border)] py-2">
            <dt className="text-[var(--muted)]">Username</dt>
            <dd>{me.data?.username ?? "—"}</dd>
          </div>
          <div className="flex justify-between border-b border-[var(--border)] py-2">
            <dt className="text-[var(--muted)]">Role</dt>
            <dd className="capitalize">{me.data?.role}</dd>
          </div>
          <div className="flex justify-between py-2">
            <dt className="text-[var(--muted)]">Groups</dt>
            <dd>{me.data?.groups?.join(", ") || "—"}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}