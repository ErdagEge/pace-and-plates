import { Navigation } from "@/features/navigation";
import { UpdateNotice } from "@/features/shell/update-notice";

export default function TabsLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="md:mx-auto md:grid md:max-w-5xl md:grid-cols-[13rem_minmax(0,1fr)] md:gap-14 md:px-8">
      <Navigation />
      <main className="mx-auto w-full max-w-2xl px-5 pt-6 pb-44 md:px-0 md:py-12">
        {children}
        <UpdateNotice />
      </main>
    </div>
  );
}
