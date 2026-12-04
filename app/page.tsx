import Link from "next/link";
import {
    ArrowRight,
    Receipt,
    TrendingUp,
    CalendarRange,
    Zap,
    Download,
    Play
} from "lucide-react";
import { auth } from "@/auth";
import { isDemoLoginEnabled } from "@/app/lib/security-flags";

export default async function LandingPage() {
    const session = await auth();

    return (
        <main className="min-h-screen flex flex-col justify-between bg-[#09090b] text-white selection:bg-zinc-700">
            <header className="w-full max-w-5xl mx-auto px-6 py-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-zinc-100 text-zinc-950 flex items-center justify-center font-bold text-lg">
                        F
                    </div>
                    <span className="font-bold text-lg tracking-tight text-white">FinanzAssist</span>
                </div>

                {session?.user && (
                    <Link
                        href="/dashboard"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm font-semibold text-white transition-colors"
                    >
                        Dashboard öffnen
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                )}
            </header>

            <div className="flex flex-col items-center text-center px-6 py-12 lg:py-16 max-w-4xl mx-auto">
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight mb-5 leading-tight">
                    Belege, Fixkosten und Budget an einem Ort
                </h1>

                <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mb-8 leading-relaxed">
                    Lade Kassenbons, Rechnungen und Verträge hoch. FinanzAssist liest die Daten aus, ordnet sie Kategorien zu und zeigt Ausgaben, Abos und ablaufende Garantien.
                </p>

                {session?.user ? (
                    <Link
                        href="/dashboard"
                        className="inline-flex items-center gap-2 px-6 py-3 bg-white text-zinc-950 font-semibold rounded-xl hover:bg-zinc-200 transition-colors"
                    >
                        Weiter zum Dashboard
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                ) : (
                    <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                        <form
                            action={async () => {
                                "use server";
                                const { signIn } = await import("@/auth");
                                await signIn("google", { redirectTo: "/dashboard" });
                            }}
                            className="w-full sm:w-auto"
                        >
                            <button
                                type="submit"
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-white text-zinc-950 font-semibold rounded-xl hover:bg-zinc-200 transition-colors cursor-pointer"
                            >
                                Mit Google anmelden
                            </button>
                        </form>

                        {isDemoLoginEnabled() && (
                        <form
                            action={async () => {
                                "use server";
                                const { createDemoUser } = await import("./lib/actions/demo");
                                const result = await createDemoUser();
                                if (result.success && result.userId) {
                                    const { signIn } = await import("@/auth");
                                    await signIn("credentials", { id: result.userId, redirectTo: "/dashboard" });
                                }
                            }}
                            className="w-full sm:w-auto"
                        >
                            <button
                                type="submit"
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-zinc-900 text-zinc-100 font-semibold rounded-xl hover:bg-zinc-800 transition-colors border border-white/10 cursor-pointer"
                            >
                                <Play className="w-4 h-4" aria-hidden="true" />
                                Demo ansehen
                            </button>
                        </form>
                        )}
                    </div>
                )}

                <ul className="mt-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-left w-full">
                    {[
                        {
                            icon: Receipt,
                            title: "Belege erfassen",
                            desc: "Kassenbons und PDFs hochladen, Einzelposten und Händler werden erkannt und lassen sich korrigieren."
                        },
                        {
                            icon: TrendingUp,
                            title: "Budget",
                            desc: "Budgets pro Kategorie und eine Warnung, wenn Preise um mehr als 10 % steigen."
                        },
                        {
                            icon: CalendarRange,
                            title: "Fixkosten und Garantien",
                            desc: "Abos, Fälligkeiten, Termine, Müllabfuhr und ablaufende Garantien im Kalender."
                        },
                        {
                            icon: Zap,
                            title: "Zählerstände",
                            desc: "Strom-, Wasser- und Gaszähler per Foto oder manuell erfassen und Nebenkosten verfolgen."
                        },
                        {
                            icon: Download,
                            title: "Export",
                            desc: "Belege nach Jahr oder Quartal als ZIP mit Excel-Übersicht, dazu ein JSON-Backup."
                        }
                    ].map((feature) => {
                        const Icon = feature.icon;
                        return (
                            <li
                                key={feature.title}
                                className="p-5 rounded-xl bg-zinc-900 border border-white/10"
                            >
                                <Icon className="w-5 h-5 text-zinc-400 mb-3" aria-hidden="true" />
                                <h2 className="text-base font-semibold text-white mb-1.5">
                                    {feature.title}
                                </h2>
                                <p className="text-sm text-zinc-400 leading-relaxed">{feature.desc}</p>
                            </li>
                        );
                    })}
                </ul>
            </div>

            <footer className="py-6 px-6 border-t border-white/5 text-center">
                <p className="text-xs text-zinc-500">FinanzAssist</p>
            </footer>
        </main>
    );
}
