'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X, ScanBarcode } from 'lucide-react';
import dynamic from 'next/dynamic';
import SidebarContent from './SidebarContent';
import BackButton from './ui/BackButton';
import { useSession } from 'next-auth/react';
import { useDialogA11y } from './ui/useDialogA11y';

const BarcodeScanner = dynamic(() => import('./BarcodeScanner'), { ssr: false });

interface MobileHeaderProps {
    storageUsage?: number;
}

export default function MobileHeader({ storageUsage = 0 }: MobileHeaderProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [showScanner, setShowScanner] = useState(false);
    const pathname = usePathname();
    const { data: session } = useSession();
    const closeMenu = () => setIsOpen(false);
    const drawerRef = useDialogA11y<HTMLDivElement>(isOpen, closeMenu);

    const showBackButton = pathname !== '/dashboard';

    return (
        <>
            <header className="lg:hidden sticky top-0 z-50 bg-[#09090b]/90 backdrop-blur-md border-b border-white/5 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-3 transition-colors duration-200">
                    {showBackButton ? (
                        <BackButton />
                    ) : (
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 bg-zinc-100 rounded-lg flex items-center justify-center">
                                <span className="text-zinc-950 font-bold text-lg">F</span>
                            </div>
                            <span className="font-bold text-zinc-100">FinanzAssist</span>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setShowScanner(true)}
                        className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/20 transition-colors duration-200"
                        title="Produkt Barcode scannen"
                        aria-label="Produkt-Barcode scannen"
                    >
                        <ScanBarcode className="w-5 h-5" aria-hidden="true" />
                    </button>
                    <button
                        onClick={() => setIsOpen(true)}
                        className="p-1.5 rounded-lg hover:bg-white/5 text-zinc-400 hover:text-zinc-100 transition-colors duration-200"
                        aria-label="Menü öffnen"
                        aria-haspopup="dialog"
                        aria-expanded={isOpen}
                    >
                        {session?.user?.image ? (
                            <img src={session.user.image} alt="" className="w-8 h-8 rounded-full border border-white/10" />
                        ) : (
                            <div className="w-8 h-8 rounded-full bg-zinc-800 border border-white/10 flex items-center justify-center text-zinc-400">
                                <Menu className="w-5 h-5" aria-hidden="true" />
                            </div>
                        )}
                    </button>
                </div>

                {/* Mobile Drawer / Overlay */}
                {isOpen && (
                    <div className="fixed inset-0 z-[100] flex">
                        <div
                            className="fixed inset-0 bg-black/80 backdrop-blur-sm transition-opacity duration-300 animate-in fade-in"
                            onClick={() => setIsOpen(false)}
                            aria-hidden="true"
                        />
                        <div
                            ref={drawerRef}
                            role="dialog"
                            aria-modal="true"
                            aria-label="Hauptmenü"
                            className="relative w-[280px] max-w-[82vw] h-full bg-[#09090b] border-r border-white/10 shadow-2xl animate-in slide-in-from-left duration-300 focus:outline-none"
                        >
                            <div className="absolute top-4 right-4 z-50">
                                <button
                                    onClick={() => setIsOpen(false)}
                                    aria-label="Menü schließen"
                                    className="p-2 rounded-full bg-zinc-900 border border-white/10 text-zinc-400 hover:text-white transition-colors duration-200"
                                >
                                    <X className="w-5 h-5" aria-hidden="true" />
                                </button>
                            </div>

                            <div className="h-full overflow-hidden flex flex-col">
                                <SidebarContent
                                    storageUsage={storageUsage}
                                    onNavigate={() => setIsOpen(false)}
                                />
                            </div>
                        </div>
                    </div>
                )}
            </header>

            {showScanner && <BarcodeScanner onClose={() => setShowScanner(false)} />}
        </>
    );
}
