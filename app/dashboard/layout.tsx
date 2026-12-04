import Sidebar from '../components/Sidebar';
import MobileHeader from '../components/MobileHeader';
import AiChat from '../components/AiChat';
import OllamaStatusPopup from '../components/OllamaStatusPopup';
import DemoBanner from '../components/DemoBanner';
import GlobalDragDrop from '../components/GlobalDragDrop';
import { auth } from "@/auth";
import { getStorageUsage } from '../lib/data';
import { OLLAMA_MODEL } from '../lib/ollama';
import { AiModelProvider } from '../components/AiModelContext';
import { redirect } from 'next/navigation';

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await auth();
    // Zweite Prüfung zusätzlich zur Middleware (Defense in Depth)
    if (!session?.user?.id) redirect('/');
    const storageUsage = session?.user?.id ? await getStorageUsage(session.user.id) : 0;

    return (
        <AiModelProvider model={OLLAMA_MODEL}>
        <div className="flex h-screen w-full overflow-hidden bg-[#09090b]">
            <Sidebar storageUsage={storageUsage} />
            <div className="flex-1 flex flex-col min-w-0 lg:pl-64 h-full relative overflow-y-auto no-scrollbar">
                <div className="sticky top-0 z-40 bg-[#09090b]/85 backdrop-blur-xl">
                    <DemoBanner />
                    <MobileHeader storageUsage={storageUsage} />
                </div>
                <div className="flex-1 w-full relative">
                    <GlobalDragDrop>
                        {children}
                    </GlobalDragDrop>
                </div>
            </div>
            <OllamaStatusPopup />
            <AiChat />
        </div>
        </AiModelProvider>
    );
}
