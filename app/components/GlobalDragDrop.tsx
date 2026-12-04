'use client';

import React, { useState, useEffect } from 'react';
import { UploadCloudIcon, FileIcon, Loader2Icon, CheckCircle2Icon } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function GlobalDragDrop({ children }: { children: React.ReactNode }) {
    const [isDragging, setIsDragging] = useState(false);
    const [uploadingFiles, setUploadingFiles] = useState<File[]>([]);
    const [uploadMessage, setUploadMessage] = useState<string | null>(null);
    const router = useRouter();

    useEffect(() => {
        const handleWindowDragOver = (e: DragEvent) => {
            if (e.dataTransfer?.types?.includes('Files')) {
                e.preventDefault();
                setIsDragging(true);
            }
        };

        const handleWindowDragLeave = (e: DragEvent) => {
            e.preventDefault();
            if (e.clientX === 0 && e.clientY === 0) {
                setIsDragging(false);
            }
        };

        const handleWindowDrop = (e: DragEvent) => {
            e.preventDefault();
            setIsDragging(false);
        };

        window.addEventListener('dragover', handleWindowDragOver);
        window.addEventListener('dragleave', handleWindowDragLeave);
        window.addEventListener('drop', handleWindowDrop);

        return () => {
            window.removeEventListener('dragover', handleWindowDragOver);
            window.removeEventListener('dragleave', handleWindowDragLeave);
            window.removeEventListener('drop', handleWindowDrop);
        };
    }, []);

    const processUploads = async (files: File[]) => {
        setUploadingFiles(files);
        let processedCount = 0;
        let lastError: string | null = null;

        for (const file of files) {
            const formData = new FormData();
            formData.append('file', file);

            try {
                const res = await fetch('/api/upload', {
                    method: 'POST',
                    body: formData
                });
                if (res.ok) processedCount++;
                else lastError = (await res.json().catch(() => null))?.message || `Upload fehlgeschlagen (HTTP ${res.status})`;
            } catch (err) {
                console.error(err);
                lastError = 'Upload fehlgeschlagen: keine Verbindung zum Server.';
            }
        }

        setUploadingFiles([]);
        if (processedCount > 0) {
            setUploadMessage(`${processedCount} ${processedCount === 1 ? 'Beleg' : 'Belege'} erfolgreich analysiert${lastError ? ` · ${lastError}` : ''}`);
            router.refresh();
            setTimeout(() => setUploadMessage(null), lastError ? 12000 : 4000);
        } else if (lastError) {
            // Fehler sichtbar machen statt still zu verschlucken
            setUploadMessage(lastError);
            setTimeout(() => setUploadMessage(null), 12000);
        }
    };

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);

        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const files = Array.from(e.dataTransfer.files);
            await processUploads(files);
        }
    };

    return (
        <div className="relative min-h-full" onDrop={isDragging ? handleDrop : undefined}>
            {children}

            {/* Fullscreen Drag Overlay */}
            {isDragging && (
                <div className="fixed inset-4 lg:left-68 z-50 rounded-3xl border-2 border-dashed border-indigo-500 bg-zinc-950/90 backdrop-blur-md flex flex-col items-center justify-center text-indigo-400 transition-all duration-200 pointer-events-none">
                    <div className="bg-indigo-500/10 border border-indigo-500/20 p-6 rounded-3xl mb-4">
                        <UploadCloudIcon className="w-12 h-12" />
                    </div>
                    <h2 className="text-2xl font-black text-white tracking-tight">Belege & PDFs hier ablegen</h2>
                    <p className="text-zinc-400 mt-2 text-sm">KI-Extraktion startet sofort nach dem Loslassen</p>
                </div>
            )}

            {/* Uploading Toast */}
            {uploadingFiles.length > 0 && (
                <div className="fixed bottom-6 left-6 lg:left-72 z-50 bg-zinc-900/95 backdrop-blur-xl rounded-2xl shadow-2xl border border-white/10 p-4 w-80 animate-in slide-in-from-bottom-4">
                    <div className="flex items-center justify-between mb-3">
                        <h4 className="font-bold text-white text-sm">KI verarbeitet Belege...</h4>
                        <Loader2Icon className="w-4 h-4 text-indigo-400 animate-spin" />
                    </div>
                    <div className="space-y-2 max-h-40 overflow-y-auto no-scrollbar">
                        {uploadingFiles.map((file, idx) => (
                            <div key={idx} className="flex items-center gap-3 text-xs text-zinc-300">
                                <FileIcon className="w-4 h-4 text-indigo-400 shrink-0" />
                                <span className="truncate flex-1">{file.name}</span>
                                <span className="text-xs text-zinc-500 uppercase font-bold">Aktiv</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Completion Toast */}
            {uploadMessage && (
                <div className="fixed bottom-6 left-6 lg:left-72 z-50 bg-emerald-950/90 backdrop-blur-xl rounded-2xl shadow-2xl border border-emerald-500/30 px-4 py-3 flex items-center gap-3 text-emerald-300 text-xs font-bold animate-in slide-in-from-bottom-4">
                    <CheckCircle2Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{uploadMessage}</span>
                </div>
            )}
        </div>
    );
}
