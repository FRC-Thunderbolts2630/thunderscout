import { RequireRole } from '@/app/ui/shell/require-role';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    return <RequireRole role="admin">{children}</RequireRole>;
}
