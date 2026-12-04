'use client';

import React, { useState, useCallback, useId } from 'react';
import { useRouter } from 'next/navigation';
import { UploadCloud, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';

interface FileUploaderProps {
    compact?: boolean;
}

export default function FileUploader({ compact = false }: FileUploaderProps) {
    const [isDragOver, setIsDragOver] = useState(false);
    const [uploadStatus, setUploadStatus] = useState<string>('');
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const router = useRouter();
    const inputId = useId();

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
    }, []);

    const uploadFile = async (file: File): Promise<{ ok: boolean; message?: string }> => {
        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData,
            });
            const json = await response.json().catch(() => ({}));
            return { ok: response.ok, message: json.message };
        } catch (error) {
            console.error('Error uploading file:', error);
            return { ok: false, message: 'Netzwerkfehler beim Upload' };
        }
    };

    const uploadFiles = async (files: File[]) => {
        setFeedback(null);
        setUploadStatus(`KI analysiert ${files.length} ${files.length === 1 ? 'Beleg' : 'Belege'}...`);

        let successCount = 0;
        let lastError = '';
        let autoMergeMsg = '';

        for (let i = 0; i < files.length; i++) {
            setUploadStatus(`Verarbeite ${i + 1} / ${files.length}: ${files[i].name.slice(0, 22)}...`);
            const res = await uploadFile(files[i]);
            if (res.ok) {
                successCount++;
                if (
                    res.message &&
                    (res.message.includes('automatisch zusammengefügt') ||
                        res.message.includes('ausgeschnitten'))
                ) {
                    autoMergeMsg = res.message;
                }
            } else if (res.message) {
                lastError = res.message;
            }
        }

        setUploadStatus('');
        if (successCount > 0) {
            setFeedback({
                type: 'success',
                text: autoMergeMsg || `${successCount} ${successCount === 1 ? 'Beleg' : 'Belege'} erfasst!`
            });
            router.refresh();
            setTimeout(() => setFeedback(null), 5000);
        } else {
            setFeedback({
                type: 'error',
                text: lastError || 'Upload fehlgeschlagen'
            });
        }
    };

    const handleDrop = async (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);

        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const files = Array.from(e.dataTransfer.files);
            await uploadFiles(files);
        }
    };

    const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            const files = Array.from(e.target.files);
            await uploadFiles(files);
            e.target.value = '';
        }
    };

    if (compact) {
        return (
            <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`relative rounded-2xl border transition-all ${
                    isDragOver
                        ? 'border-indigo-500 bg-indigo-500/10'
                        : 'border-white/10 bg-zinc-900/70 hover:border-white/20'
                }`}
            >
                <input
                    type="file"
                    onChange={handleChange}
                    className="hidden"
                    id={inputId}
                    accept="image/*,application/pdf"
                    multiple
                />
                <label
                    htmlFor={inputId}
                    className="flex items-center gap-3 px-4 py-2.5 cursor-pointer text-xs font-bold text-zinc-200 hover:text-white"
                >
                    {uploadStatus ? (
                        <>
                            <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
                            <span className="truncate max-w-[180px] text-indigo-300">{uploadStatus}</span>
                        </>
                    ) : feedback ? (
                        <>
                            {feedback.type === 'success' ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                            )}
                            <span className={feedback.type === 'success' ? 'text-emerald-300' : 'text-rose-300'}>
                                {feedback.text}
                            </span>
                        </>
                    ) : (
                        <>
                            <div className="p-1.5 rounded-lg bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                                <UploadCloud className="w-4 h-4" />
                            </div>
                            <div className="text-left">
                                <div className="text-xs font-bold text-white leading-tight">Beleg scannen / Upload</div>
                                <div className="text-xs text-zinc-500 font-normal">Foto, PDF oder HEIC</div>
                            </div>
                        </>
                    )}
                </label>
            </div>
        );
    }

    return (
        <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-3xl p-8 text-center transition-all duration-300 ${
                isDragOver
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-white/10 hover:border-white/20 bg-zinc-900/30'
            }`}
        >
            <div className="flex flex-col items-center justify-center gap-2.5">
                {uploadStatus ? (
                    <div className="flex flex-col items-center gap-3 py-2">
                        <Loader2 className="w-10 h-10 text-indigo-400 animate-spin" />
                        <div className="text-indigo-300 font-bold text-sm">{uploadStatus}</div>
                    </div>
                ) : (
                    <>
                        <div className="w-12 h-12 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 rounded-2xl flex items-center justify-center mb-1">
                            <UploadCloud className="w-6 h-6" />
                        </div>
                        <p className="text-zinc-100 font-bold text-sm">Belege, Rechnungen & Zählerfotos hochladen</p>
                        <p className="text-zinc-500 text-xs">
                            Ziehe Bilder (JPG, PNG, HEIC) oder PDFs hierher – Sammelbelege werden automatisch zugeschnitten
                        </p>
                        <input
                            type="file"
                            onChange={handleChange}
                            className="hidden"
                            id={inputId}
                            accept="image/*,application/pdf"
                            multiple
                        />
                        <div className="flex items-center gap-3 mt-2">
                            <label
                                htmlFor={inputId}
                                className="px-5 py-2.5 bg-white text-zinc-950 hover:bg-zinc-200 rounded-xl transition-all font-bold text-xs cursor-pointer"
                            >
                                Dateien auswählen
                            </label>
                        </div>
                        {feedback && (
                            <div className={`mt-2 flex items-center gap-1.5 text-xs font-bold ${
                                feedback.type === 'success' ? 'text-emerald-400' : 'text-rose-400'
                            }`}>
                                {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                                {feedback.text}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
