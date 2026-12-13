import { RequireRole } from '@/app/ui/shell/require-role';

// Strategy pages are admin-only; the unlock dialog renders in place so deep links survive.
export default function Layout({ children }: { children: React.ReactNode }) {
    return <RequireRole role="admin" title="Strategy">{children}</RequireRole>;
}
