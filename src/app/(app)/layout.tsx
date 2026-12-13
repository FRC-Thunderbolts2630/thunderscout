import { AppShell } from '@/app/ui/shell/app-shell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
    return <AppShell>{children}</AppShell>;
}
