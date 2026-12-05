import { Sidebar } from "@/components/Sidebar";

export function AppShell({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="relative z-[1] flex h-screen w-full overflow-hidden">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[66px] shrink-0 items-center justify-between border-b border-white/[0.08] px-[30px] backdrop-blur-[10px]">
          <div className="font-display text-[19px] font-semibold">{title}</div>
          {subtitle && <div className="text-[12.5px] text-ink-dimmer">{subtitle}</div>}
        </div>

        <div className="flex-1 overflow-y-auto px-[34px] pb-[60px] pt-[30px]">{children}</div>
      </div>
    </div>
  );
}
