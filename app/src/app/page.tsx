import { DashboardShell } from "@/components/DashboardShell";
import { HeroSection }    from "@/components/HeroSection";

export default function Home() {
  return (
    <main className="min-h-screen">
      <HeroSection />
      <DashboardShell />
    </main>
  );
}
