import { Metadata } from "next";
import { DashboardShell } from "@/components/DashboardShell";
import { HeroSection }    from "@/components/HeroSection";
import { StatsBar }       from "@/components/dashboard/StatsBar";
import { BlinksSection }  from "@/components/dashboard/BlinksSection";
export const metadata: Metadata = { title: "Lumina — Autonomous RWA Yield Optimizer", description: "Deploy AI agents that maximize Real World Asset yields on Solana" };
export default function Home() {
  return (
    <main className="min-h-screen bg-gray-950">
      <HeroSection />
      <StatsBar />
      <DashboardShell />
      <BlinksSection />
    </main>
  );
}
