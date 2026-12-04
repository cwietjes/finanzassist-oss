'use client';

import React from 'react';
import SidebarContent from './SidebarContent';

interface SidebarProps {
    storageUsage?: number;
}

export default function Sidebar({ storageUsage = 0 }: SidebarProps) {
    return (
        <aside className="fixed left-0 top-0 z-50 h-screen w-64 hidden lg:flex flex-col bg-[#09090b] border-r border-white/5">
            <SidebarContent storageUsage={storageUsage} />
        </aside>
    );
}
