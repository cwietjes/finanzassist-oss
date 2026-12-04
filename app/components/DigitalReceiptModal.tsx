'use client';

import React, { useState, useEffect } from 'react';
import { Document, LineItem, ALL_CATEGORIES } from '../lib/document-model';
import {
    SaveIcon,
    XIcon,
    Trash2Icon,
    ZoomInIcon,
    ZoomOutIcon,
    TagIcon,
    StoreIcon,
    HelpCircleIcon,
    RotateCcwIcon,
    CheckCircle2Icon,
    PlusIcon,
    CalculatorIcon,
    FileTextIcon,
    EyeIcon,
    Edit3Icon,
    RepeatIcon,
    ShieldCheckIcon,
    RefreshCwIcon,
    SparklesIcon,
    ScissorsIcon
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
    updateDocumentAction,
    updateLineItemAction,
    addLineItemAction,
    deleteLineItemAction,
    deleteDocument,
    rescanDocumentAction,
    detectCropBoxesAction,
    cropAndSplitDocumentAction
} from '../lib/actions';
import { useAiModelName } from './AiModelContext';
import { toDateInputValue, fromDateInputValue } from '../lib/date-input';
import { useDialogA11y } from './ui/useDialogA11y';

interface DigitalReceiptModalProps {
    isOpen: boolean;
    onClose: () => void;
    document: Document;
    initialLineItems: LineItem[];
}

export default function DigitalReceiptModal({
    isOpen,
    onClose,
    document,
    initialLineItems
}: DigitalReceiptModalProps) {
    const aiModel = useAiModelName();
    const [docData, setDocData] = useState<Document>(document);
    const [items, setItems] = useState<LineItem[]>(initialLineItems || []);
    const [isSaving, setIsSaving] = useState(false);
    const [isRescanning, setIsRescanning] = useState(false);
    const [rescanMsg, setRescanMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'saved'>('idle');
    const [mobileView, setMobileView] = useState<'editor' | 'preview'>('editor');

    const [zoomLevel, setZoomLevel] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [isDragging, setIsDragging] = useState(false);
    const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
    const [imageError, setImageError] = useState(false);

    // Multi-Receipt Crop & Split State
    const [isCropMode, setIsCropMode] = useState(false);
    const [isCropping, setIsCropping] = useState(false);
    const [cropBoxes, setCropBoxes] = useState<{ ymin: number; xmin: number; ymax: number; xmax: number }[]>([]);
    const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
    const [drawCurrent, setDrawCurrent] = useState<{ x: number; y: number } | null>(null);
    const imageWrapperRef = React.useRef<HTMLDivElement>(null);

    const router = useRouter();

    // Neuer Beleg übergeben → Formular zurücksetzen (Zustandsanpassung während des Renderns)
    const [lastProps, setLastProps] = useState({ document, initialLineItems });
    if (lastProps.document !== document || lastProps.initialLineItems !== initialLineItems) {
        setLastProps({ document, initialLineItems });
        setDocData(document);
        setItems(initialLineItems || []);
        setImageError(false);
        setConfirmDelete(false);
    }

    const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onClose);

    useEffect(() => {
        if (isOpen) window.document.body.style.overflow = 'hidden';
        else window.document.body.style.overflow = 'unset';
        return () => { window.document.body.style.overflow = 'unset'; };
    }, [isOpen]);

    if (!isOpen) return null;

    const isPdf = docData.fileUrl?.toLowerCase().endsWith('.pdf');

    const handleSave = async () => {
        setIsSaving(true);
        await updateDocumentAction(docData.id, {
            title: docData.title,
            date: docData.date,
            dueDate: docData.dueDate,
            warrantyEndDate: docData.warrantyEndDate,
            amount: Number(docData.amount) || 0,
            currency: docData.currency,
            category: docData.category,
            status: docData.status,
            isSubscription: Boolean(docData.isSubscription),
            subscriptionFrequency: docData.isSubscription ? (docData.subscriptionFrequency || 'monthly') : null,
            aiSummary: docData.aiSummary,
        });

        for (const item of items) {
            if (item.id) {
                await updateLineItemAction(item.id, {
                    productName: item.productName,
                    amount: Number(item.amount) || 0,
                    brandType: item.brandType,
                    quantity: Number(item.quantity) || 1,
                    category: docData.category
                });
            }
        }

        setIsSaving(false);
        setSaveStatus('saved');
        router.refresh();
        setTimeout(() => setSaveStatus('idle'), 2500);
    };

    const handleAddItem = async () => {
        const res = await addLineItemAction(docData.id, {
            productName: 'Neuer Artikel',
            amount: 0,
            quantity: 1,
            currency: docData.currency || 'EUR',
            category: docData.category,
            brandType: 'Unknown'
        });
        if (res.success && res.item) {
            setItems(prev => [...prev, res.item!]);
        }
    };

    const handleRemoveItem = async (idx: number) => {
        const target = items[idx];
        if (target?.id) {
            await deleteLineItemAction(target.id);
        }
        setItems(prev => prev.filter((_, i) => i !== idx));
    };

    const handleRecalculateTotal = () => {
        const sum = items.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
        setDocData(prev => ({ ...prev, amount: Number(sum.toFixed(2)) }));
    };

    const handleRescan = async () => {
        setIsRescanning(true);
        setRescanMsg(null);
        const res = await rescanDocumentAction(docData.id);
        setIsRescanning(false);

        if (res.success && res.document) {
            setDocData(res.document);
            setItems(res.document.lineItems || []);
            setRescanMsg({
                type: 'success',
                text: `Beleg erfolgreich per KI (${aiModel}) neu gescannt!`,
            });
            router.refresh();
            setTimeout(() => setRescanMsg(null), 4000);
        } else {
            setRescanMsg({
                type: 'error',
                text: res.error || 'Erneutes Scannen fehlgeschlagen.',
            });
        }
    };

    const handleOpenCropMode = async () => {
        setZoomLevel(1);
        setPan({ x: 0, y: 0 });
        setRotation(0);
        setMobileView('preview');
        setIsCropMode(true);
        setIsCropping(true);
        const res = await detectCropBoxesAction(docData.id);
        setIsCropping(false);
        if (res.boxes && res.boxes.length > 0) {
            setCropBoxes(res.boxes);
        } else {
            setCropBoxes([
                { ymin: 20, xmin: 20, ymax: 980, xmax: 485 },
                { ymin: 20, xmin: 515, ymax: 980, xmax: 980 },
            ]);
        }
    };

    const handleExecuteCrop = async () => {
        if (cropBoxes.length === 0) return;
        setIsCropping(true);
        setRescanMsg(null);
        const res = await cropAndSplitDocumentAction(docData.id, cropBoxes);
        setIsCropping(false);

        if (res.success && res.primaryDocument) {
            setDocData(res.primaryDocument);
            setItems(res.primaryDocument.lineItems || []);
            setIsCropMode(false);
            setRescanMsg({
                type: 'success',
                text:
                    (res.count || 1) > 1
                        ? `✂️ ${res.count} Kassenzettel erfolgreich ausgeschnitten & als eigene Belege gespeichert!`
                        : '✂️ Kassenzettel erfolgreich freigestellt & neu gescannt!',
            });
            router.refresh();
            setTimeout(() => setRescanMsg(null), 5000);
        } else {
            setRescanMsg({
                type: 'error',
                text: res.error || 'Ausschneiden fehlgeschlagen.',
            });
        }
    };

    const getNormalizedCoords = (e: React.MouseEvent) => {
        if (!imageWrapperRef.current) return null;
        const rect = imageWrapperRef.current.getBoundingClientRect();
        const x = Math.max(0, Math.min(1000, Math.round(((e.clientX - rect.left) / rect.width) * 1000)));
        const y = Math.max(0, Math.min(1000, Math.round(((e.clientY - rect.top) / rect.height) * 1000)));
        return { x, y };
    };

    const handleCropMouseDown = (e: React.MouseEvent) => {
        if (!isCropMode) return;
        e.stopPropagation();
        const pt = getNormalizedCoords(e);
        if (pt) {
            setDrawStart(pt);
            setDrawCurrent(pt);
        }
    };

    const handleCropMouseMove = (e: React.MouseEvent) => {
        if (!isCropMode || !drawStart) return;
        e.stopPropagation();
        const pt = getNormalizedCoords(e);
        if (pt) setDrawCurrent(pt);
    };

    const handleCropMouseUp = (e: React.MouseEvent) => {
        if (!isCropMode || !drawStart || !drawCurrent) return;
        e.stopPropagation();
        const xmin = Math.min(drawStart.x, drawCurrent.x);
        const xmax = Math.max(drawStart.x, drawCurrent.x);
        const ymin = Math.min(drawStart.y, drawCurrent.y);
        const ymax = Math.max(drawStart.y, drawCurrent.y);

        if (xmax - xmin > 40 && ymax - ymin > 40) {
            setCropBoxes(prev => [...prev, { ymin, xmin, ymax, xmax }]);
        }
        setDrawStart(null);
        setDrawCurrent(null);
    };

    const handleDeleteDocument = async () => {
        setIsDeleting(true);
        await deleteDocument(docData.id);
        setIsDeleting(false);
        onClose();
        router.refresh();
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        if (zoomLevel > 1) {
            setIsDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        }
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (isDragging) {
            setPan({
                x: e.clientX - dragStart.x,
                y: e.clientY - dragStart.y
            });
        }
    };

    const handleMouseUp = () => setIsDragging(false);

    const handleWheel = (e: React.WheelEvent) => {
        if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.15 : 0.15;
            setZoomLevel(Math.min(5, Math.max(0.5, zoomLevel + delta)));
        }
    };

    const toggleBrandType = (index: number) => {
        const newItems = [...items];
        const current = newItems[index].brandType;
        if (current === 'Brand') newItems[index].brandType = 'StoreBrand';
        else if (current === 'StoreBrand') newItems[index].brandType = 'Unknown';
        else newItems[index].brandType = 'Brand';
        setItems(newItems);
    };

    return (
        <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Digitaler Twin – Beleg bearbeiten"
            className="fixed inset-0 z-[90] flex flex-col lg:flex-row bg-zinc-950 animate-in zoom-in-95 duration-200 focus:outline-none"
        >
            {/* Mobile Top Bar & View Switcher */}
            <div className="lg:hidden flex items-center justify-between px-4 py-3 bg-zinc-900 border-b border-white/10 z-30">
                <button
                    onClick={onClose}
                    className="p-2 rounded-xl bg-zinc-800 text-zinc-300 hover:text-white flex items-center gap-1.5 text-xs font-bold"
                >
                    <XIcon className="w-4 h-4" />
                    Schließen
                </button>
                <div className="flex bg-zinc-950 p-1 rounded-xl border border-white/10">
                    <button
                        onClick={() => setMobileView('editor')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                            mobileView === 'editor' ? 'bg-white text-zinc-950' : 'text-zinc-400'
                        }`}
                    >
                        <Edit3Icon className="w-3.5 h-3.5" />
                        Digitaler Twin
                    </button>
                    <button
                        onClick={() => setMobileView('preview')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                            mobileView === 'preview' ? 'bg-white text-zinc-950' : 'text-zinc-400'
                        }`}
                    >
                        <EyeIcon className="w-3.5 h-3.5" />
                        Originalbeleg
                    </button>
                </div>
            </div>

            {/* LEFT: Original Receipt / PDF Viewer */}
            <div
                className={`${
                    mobileView === 'preview' ? 'flex' : 'hidden'
                } lg:flex w-full lg:w-7/12 flex-1 bg-zinc-950 relative items-center justify-center overflow-hidden p-4 lg:p-12`}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onWheel={handleWheel}
            >
                {/* Desktop Top Controls */}
                <div className="hidden lg:flex absolute top-6 left-6 z-20 gap-3 flex-wrap">
                    <button
                        onClick={onClose}
                        className="bg-zinc-900/90 backdrop-blur-md text-zinc-200 p-3 rounded-2xl hover:bg-zinc-800 hover:text-white transition-all border border-white/10"
                        title="Schließen"
                        aria-label="Schließen"
                    >
                        <XIcon className="w-5 h-5" />
                    </button>
                    {!isPdf && (
                        <>
                            <button
                                onClick={() => setRotation((rotation + 90) % 360)}
                                className="bg-zinc-900/90 backdrop-blur-md text-zinc-200 px-4 py-3 rounded-2xl hover:bg-zinc-800 hover:text-white transition-all border border-white/10 flex items-center gap-2 cursor-pointer"
                                title="Drehen (90°)"
                            >
                                <RotateCcwIcon className="w-4 h-4" />
                                <span className="text-xs font-bold uppercase tracking-wider">Drehen</span>
                            </button>
                            <button
                                onClick={() => (isCropMode ? setIsCropMode(false) : handleOpenCropMode())}
                                className={`px-4 py-3 rounded-2xl transition-all border flex items-center gap-2 cursor-pointer ${
                                    isCropMode
                                        ? 'bg-emerald-500 text-zinc-950 border-emerald-400 font-black'
                                        : 'bg-zinc-900/90 backdrop-blur-md text-emerald-300 hover:bg-zinc-800 border-emerald-500/30 font-bold'
                                }`}
                                title="Mehrere Kassenzettel auf dem Foto ausschneiden & trennen"
                            >
                                <ScissorsIcon className="w-4 h-4" />
                                <span className="text-xs uppercase tracking-wider">
                                    {isCropMode ? 'Zuschnitt beenden' : 'Kassenzettel ausschneiden / trennen'}
                                </span>
                            </button>
                        </>
                    )}
                </div>

                {/* Interactive Multi-Receipt Crop Toolbar */}
                {isCropMode && !isPdf && (
                    <div className="absolute top-20 left-6 right-6 z-30 p-3.5 rounded-2xl bg-zinc-900/95 backdrop-blur-xl border-2 border-emerald-500/50 shadow-2xl flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-black text-emerald-300 uppercase tracking-wider mr-1">
                                ✂️ Kassenzettel-Schneider ({cropBoxes.length}):
                            </span>
                            <button
                                type="button"
                                onClick={handleOpenCropMode}
                                className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-[11px] font-bold text-white cursor-pointer"
                            >
                                ⚡ Auto-Erkennung
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    setCropBoxes([
                                        { ymin: 15, xmin: 15, ymax: 985, xmax: 490 },
                                        { ymin: 15, xmin: 510, ymax: 985, xmax: 985 },
                                    ])
                                }
                                className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-[11px] font-bold text-zinc-200 cursor-pointer"
                            >
                                2 Zettel (Links | Rechts)
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    setCropBoxes([
                                        { ymin: 15, xmin: 15, ymax: 985, xmax: 325 },
                                        { ymin: 15, xmin: 340, ymax: 985, xmax: 660 },
                                        { ymin: 15, xmin: 675, ymax: 985, xmax: 985 },
                                    ])
                                }
                                className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-[11px] font-bold text-zinc-200 cursor-pointer"
                            >
                                3 Zettel
                            </button>
                            <button
                                type="button"
                                onClick={() => setCropBoxes([])}
                                className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-[11px] font-bold text-zinc-400 hover:text-white cursor-pointer"
                            >
                                Alle Rahmen löschen (Mit Maus neu ziehen)
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={handleExecuteCrop}
                            disabled={isCropping || cropBoxes.length === 0}
                            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                        >
                            {isCropping
                                ? 'Schneide aus & scanne...'
                                : `✂️ ${cropBoxes.length} Kassenzettel ausschneiden & speichern`}
                        </button>
                    </div>
                )}

                {/* Zoom Controls */}
                {!isPdf && (
                    <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex gap-2 bg-zinc-900/90 backdrop-blur-xl rounded-2xl p-1.5 border border-white/10 shadow-2xl">
                        <button
                            onClick={() => { setZoomLevel(Math.max(0.5, zoomLevel - 0.25)); setPan({ x: 0, y: 0 }); }}
                            className="text-zinc-300 p-2.5 hover:bg-white/10 rounded-xl transition-colors"
                            title="Rauszoomen"
                            aria-label="Rauszoomen"
                        >
                            <ZoomOutIcon className="w-4 h-4" />
                        </button>
                        <div className="flex items-center px-3 min-w-[70px] justify-center">
                            <span className="text-zinc-200 text-xs font-bold font-mono">{Math.round(zoomLevel * 100)}%</span>
                        </div>
                        <button
                            onClick={() => setZoomLevel(Math.min(5, zoomLevel + 0.25))}
                            className="text-zinc-300 p-2.5 hover:bg-white/10 rounded-xl transition-colors"
                            title="Reinzoomen"
                            aria-label="Reinzoomen"
                        >
                            <ZoomInIcon className="w-4 h-4" />
                        </button>
                        <div className="w-px bg-white/10 my-1"></div>
                        <button
                            onClick={() => { setZoomLevel(1); setPan({ x: 0, y: 0 }); setRotation(0); }}
                            className="text-zinc-300 px-3 hover:bg-white/10 rounded-xl transition-colors text-xs font-bold"
                        >
                            Reset
                        </button>
                    </div>
                )}

                {isPdf ? (
                    <iframe
                        src={docData.fileUrl}
                        title={docData.title}
                        className="w-full h-full rounded-2xl border border-white/10 bg-zinc-900"
                    />
                ) : (
                    <div
                        className="transition-transform duration-200 ease-out origin-center select-none"
                        style={{
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomLevel}) rotate(${rotation}deg)`,
                            cursor: isDragging ? 'grabbing' : zoomLevel > 1 ? 'grab' : 'default'
                        }}
                    >
                        {docData.fileUrl && !imageError ? (
                            <div
                                ref={imageWrapperRef}
                                onMouseDown={handleCropMouseDown}
                                onMouseMove={handleCropMouseMove}
                                onMouseUp={handleCropMouseUp}
                                className={`relative inline-block ${isCropMode ? 'cursor-crosshair' : ''}`}
                            >
                                <img
                                    src={docData.fileUrl}
                                    alt="Beleg Original"
                                    className="max-w-full max-h-[78vh] object-contain shadow-2xl rounded-xl pointer-events-none ring-1 ring-white/10"
                                    onError={() => setImageError(true)}
                                />

                                {/* Render Detected / Drawn Crop Boxes */}
                                {isCropMode &&
                                    cropBoxes.map((box, idx) => (
                                        <div
                                            key={idx}
                                            style={{
                                                top: `${box.ymin / 10}%`,
                                                left: `${box.xmin / 10}%`,
                                                height: `${(box.ymax - box.ymin) / 10}%`,
                                                width: `${(box.xmax - box.xmin) / 10}%`,
                                            }}
                                            className="absolute border-2 border-emerald-400 bg-emerald-500/15 rounded-lg flex items-start justify-between p-1.5"
                                        >
                                            <span className="px-2 py-0.5 rounded bg-emerald-500 text-zinc-950 font-black text-xs uppercase shadow">
                                                Zettel {idx + 1}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={e => {
                                                    e.stopPropagation();
                                                    setCropBoxes(prev => prev.filter((_, i) => i !== idx));
                                                }}
                                                className="w-5 h-5 rounded bg-zinc-950/90 text-rose-400 hover:bg-rose-500 hover:text-white flex items-center justify-center text-xs font-bold cursor-pointer"
                                                title="Diesen Rahmen entfernen"
                                aria-label={`Rahmen Zettel ${idx + 1} entfernen`}
                                            >
                                                ×
                                            </button>
                                        </div>
                                    ))}

                                {/* Active Mouse Drag Box */}
                                {isCropMode && drawStart && drawCurrent && (
                                    <div
                                        style={{
                                            top: `${Math.min(drawStart.y, drawCurrent.y) / 10}%`,
                                            left: `${Math.min(drawStart.x, drawCurrent.x) / 10}%`,
                                            height: `${Math.abs(drawCurrent.y - drawStart.y) / 10}%`,
                                            width: `${Math.abs(drawCurrent.x - drawStart.x) / 10}%`,
                                        }}
                                        className="absolute border-2 border-dashed border-indigo-400 bg-indigo-500/20 rounded-lg pointer-events-none"
                                    />
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center gap-4 p-12 bg-zinc-900/60 rounded-3xl border border-white/10 border-dashed text-center">
                                <FileTextIcon className="w-12 h-12 text-zinc-500" />
                                <div>
                                    <p className="text-zinc-200 font-bold">Kein Originalbild hinterlegt</p>
                                    <p className="text-zinc-500 text-xs mt-1">Du kannst alle Daten rechts im Digitalen Twin bearbeiten.</p>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* RIGHT: Digital Receipt Editor */}
            <div
                className={`${
                    mobileView === 'editor' ? 'flex' : 'hidden'
                } lg:flex w-full lg:w-5/12 bg-zinc-900 flex-col h-full border-l border-white/10 overflow-hidden`}
            >
                {/* Header */}
                <div className="p-6 border-b border-white/10 bg-zinc-950/60 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="text-xl font-black text-white tracking-tight">Digitaler Twin</h2>
                            <span className="text-xs font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-white/5">
                                {docData.internalId || docData.id.slice(0, 8)}
                            </span>
                        </div>
                        <p className="text-zinc-500 text-xs mt-0.5">Belegdaten, Artikel & Garantien direkt bearbeiten.</p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        {!isPdf && (
                            <button
                                type="button"
                                onClick={handleOpenCropMode}
                                disabled={isCropping}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
                                title="Mehrere Kassenzettel auf einem Bild automatisch erkennen & ausschneiden"
                            >
                                <ScissorsIcon className="w-3.5 h-3.5 text-emerald-400" />
                                <span>Zuschneiden / Trennen</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleRescan}
                            disabled={isRescanning}
                            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
                            title={`Belegdatei erneut mit lokaler KI (${aiModel}) analysieren`}
                        >
                            <RefreshCwIcon className={`w-3.5 h-3.5 ${isRescanning ? 'animate-spin text-indigo-300' : 'text-indigo-400'}`} />
                            <span>{isRescanning ? 'KI scannt...' : 'Erneut scannen (OCR)'}</span>
                        </button>

                        {saveStatus === 'saved' && (
                            <div className="bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-xl flex items-center gap-1.5">
                                <CheckCircle2Icon className="w-4 h-4 text-emerald-400" />
                                <span className="text-emerald-300 text-xs font-bold uppercase tracking-wider">Gespeichert</span>
                            </div>
                        )}
                    </div>
                </div>

                {rescanMsg && (
                    <div
                        className={`mx-6 mt-4 p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                            rescanMsg.type === 'success'
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                                : 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                        }`}
                    >
                        <SparklesIcon className="w-4 h-4 shrink-0" />
                        <span>{rescanMsg.text}</span>
                    </div>
                )}

                {/* Scrollable Receipt Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Core Document Card */}
                    <div className="bg-zinc-950 border border-white/10 rounded-2xl p-6 space-y-5">
                        {/* Merchant Title & Status */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-dashed border-white/10">
                            <div className="flex-1">
                                <label className="text-xs font-bold uppercase tracking-widest text-zinc-500 block mb-1">
                                    Händler / Titel
                                </label>
                                <input
                                    aria-label="Händler oder Titel"
                                    className="w-full text-xl font-black bg-transparent border-b border-transparent focus:border-indigo-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 text-white pb-1"
                                    value={docData.title}
                                    onChange={e => setDocData({ ...docData, title: e.target.value })}
                                    placeholder="Händler oder Dokumenttitel"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold uppercase tracking-widest text-zinc-500 block mb-1">
                                    Status
                                </label>
                                <select
                                    aria-label="Status"
                                    value={docData.status}
                                    onChange={e => setDocData({ ...docData, status: e.target.value as Document['status'] })}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase border focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                                        docData.status === 'paid'
                                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                            : docData.status === 'overdue'
                                            ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                            : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                    }`}
                                >
                                    <option value="paid" className="bg-zinc-900 text-white">Bezahlt</option>
                                    <option value="pending" className="bg-zinc-900 text-white">Offen</option>
                                    <option value="overdue" className="bg-zinc-900 text-white">Überfällig</option>
                                </select>
                            </div>
                        </div>

                        {/* Metadata Grid */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-xs font-bold uppercase tracking-widest text-zinc-500 block mb-1">
                                    Belegdatum
                                </label>
                                <input
                                    type="date"
                                    aria-label="Belegdatum"
                                    className="w-full px-3 py-2 bg-zinc-900 border border-white/10 rounded-xl text-xs font-medium text-zinc-200 focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                    value={toDateInputValue(docData.date)}
                                    onChange={e => setDocData({ ...docData, date: fromDateInputValue(e.target.value) || '' })}
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold uppercase tracking-widest text-zinc-500 block mb-1">
                                    Kategorie
                                </label>
                                <select
                                    aria-label="Kategorie"
                                    value={docData.category}
                                    onChange={e => setDocData({ ...docData, category: e.target.value as Document['category'] })}
                                    className="w-full px-3 py-2 bg-zinc-900 border border-white/10 rounded-xl text-xs font-bold text-zinc-200 focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                >
                                    {ALL_CATEGORIES.map(cat => (
                                        <option key={cat} value={cat}>{cat}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="text-xs font-bold uppercase tracking-widest text-zinc-500 block mb-1 flex items-center gap-1">
                                    <ShieldCheckIcon className="w-3 h-3 text-amber-400" />
                                    Garantie bis
                                </label>
                                <input
                                    type="date"
                                    aria-label="Garantie bis"
                                    className="w-full px-3 py-2 bg-zinc-900 border border-white/10 rounded-xl text-xs font-medium text-zinc-200 focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                    value={toDateInputValue(docData.warrantyEndDate)}
                                    onChange={e => setDocData({ ...docData, warrantyEndDate: fromDateInputValue(e.target.value) })}
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold uppercase tracking-widest text-zinc-500 block mb-1 flex items-center gap-1">
                                    <RepeatIcon className="w-3 h-3 text-indigo-400" />
                                    Wiederkehrend / Abo
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setDocData(prev => ({ ...prev, isSubscription: !prev.isSubscription }))}
                                    className={`w-full px-3 py-2 rounded-xl text-xs font-bold border transition-colors text-left ${
                                        docData.isSubscription
                                            ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                                            : 'bg-zinc-900 border-white/10 text-zinc-500'
                                    }`}
                                >
                                    {docData.isSubscription ? '✓ Monatliches Abo' : 'Einmaliger Beleg'}
                                </button>
                            </div>
                        </div>

                        {/* AI Summary */}
                        <div>
                            <label className="text-xs font-bold uppercase tracking-widest text-zinc-500 block mb-1">
                                KI-Notiz / Zusammenfassung
                            </label>
                            <textarea
                                aria-label="KI-Notiz / Zusammenfassung"
                                rows={2}
                                value={docData.aiSummary || ''}
                                onChange={e => setDocData({ ...docData, aiSummary: e.target.value })}
                                placeholder="Kurze Notiz oder Zusammenfassung zum Beleg..."
                                className="w-full px-3 py-2 bg-zinc-900 border border-white/10 rounded-xl text-xs text-zinc-300 focus:outline-none focus:border-indigo-500 resize-none"
                            />
                        </div>

                        {/* Line Items Section */}
                        <div className="pt-4 border-t border-dashed border-white/10 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-black uppercase tracking-widest text-zinc-400">
                                    Einzelposten ({items.length})
                                </span>
                                <div className="flex items-center gap-2">
                                    {items.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleRecalculateTotal}
                                            className="text-xs font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20"
                                            title="Gesamtbetrag aus Einzelposten berechnen"
                                        >
                                            <CalculatorIcon className="w-3 h-3" />
                                            Summe berechnen
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={handleAddItem}
                                        className="text-xs font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20"
                                    >
                                        <PlusIcon className="w-3 h-3" />
                                        Artikel
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                                {items.map((item, idx) => (
                                    <div
                                        key={item.id || `item-${idx}`}
                                        className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-zinc-900/90 border border-white/5 hover:border-white/10 transition-colors"
                                    >
                                        {/* Qty */}
                                        <input
                                            type="number"
                                            aria-label={`Menge: ${item.productName}`}
                                            min={1}
                                            className="w-11 py-1.5 bg-zinc-950 border border-white/10 rounded-lg text-center text-xs text-white font-bold focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                            value={item.quantity || 1}
                                            onChange={e => {
                                                const next = [...items];
                                                next[idx].quantity = Math.max(1, parseInt(e.target.value) || 1);
                                                setItems(next);
                                            }}
                                        />

                                        {/* Product Name & Brand Toggle */}
                                        <div className="flex-1 min-w-0">
                                            <input
                                                aria-label={`Artikelname ${idx + 1}`}
                                                className="w-full bg-transparent text-xs font-bold text-zinc-100 focus:outline-none focus:text-white focus-visible:ring-2 focus-visible:ring-indigo-400 rounded truncate"
                                                value={item.productName}
                                                onChange={e => {
                                                    const next = [...items];
                                                    next[idx].productName = e.target.value;
                                                    setItems(next);
                                                }}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => toggleBrandType(idx)}
                                                className={`mt-1 inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border font-black uppercase tracking-wider transition-colors ${
                                                    item.brandType === 'Brand'
                                                        ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                                        : item.brandType === 'StoreBrand'
                                                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                                        : 'bg-zinc-800 text-zinc-500 border-white/5'
                                                }`}
                                            >
                                                {item.brandType === 'Brand' && <><TagIcon className="w-2.5 h-2.5" /> Marke</>}
                                                {item.brandType === 'StoreBrand' && <><StoreIcon className="w-2.5 h-2.5" /> Eigenmarke</>}
                                                {(!item.brandType || item.brandType === 'Unknown') && <><HelpCircleIcon className="w-2.5 h-2.5" /> Typ wählen</>}
                                            </button>
                                        </div>

                                        {/* Price */}
                                        <div className="flex items-center gap-1">
                                            <input
                                                type="number"
                                                step="0.01"
                                                aria-label={`Preis: ${item.productName}`}
                                                className="w-20 py-1.5 px-2 bg-zinc-950 border border-white/10 rounded-lg text-right text-xs font-mono font-bold text-white focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-400"
                                                value={item.amount}
                                                onChange={e => {
                                                    const next = [...items];
                                                    next[idx].amount = parseFloat(e.target.value) || 0;
                                                    setItems(next);
                                                }}
                                            />
                                            <span className="text-xs text-zinc-500 font-bold">€</span>
                                        </div>

                                        {/* Remove Item */}
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveItem(idx)}
                                            className="p-1.5 text-zinc-400 hover:text-rose-400 transition-colors"
                                            title="Artikel entfernen"
                                            aria-label={`Artikel entfernen: ${item.productName}`}
                                        >
                                            <Trash2Icon className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}

                                {items.length === 0 && (
                                    <div className="text-center text-zinc-400 text-xs italic py-6 border border-dashed border-white/5 rounded-2xl">
                                        Keine Einzelposten hinterlegt. Klicke oben auf „+ Artikel“.
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Total Footer */}
                        <div className="pt-4 border-t border-dashed border-white/10 flex items-center justify-between">
                            <div>
                                <span className="text-xs font-black uppercase tracking-widest text-zinc-500 block">
                                    Gesamtbetrag
                                </span>
                                <span className="text-xs text-zinc-400">Brutto inkl. MwSt.</span>
                            </div>
                            <div className="flex items-baseline gap-2">
                                <input
                                    type="number"
                                    step="0.01"
                                    aria-label="Gesamtbetrag"
                                    className="w-32 bg-indigo-500/10 border border-indigo-500/30 text-right px-3 py-2 text-2xl font-black text-indigo-300 rounded-2xl focus:outline-none focus:border-indigo-400 focus-visible:ring-2 focus-visible:ring-indigo-400 font-mono"
                                    value={docData.amount}
                                    onChange={e => setDocData({ ...docData, amount: parseFloat(e.target.value) || 0 })}
                                />
                                <span className="text-xl font-black text-zinc-400">{docData.currency || 'EUR'}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Action Bar */}
                <div className="p-5 bg-zinc-950 border-t border-white/10 flex items-center justify-between gap-3">
                    {!confirmDelete ? (
                        <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 transition-colors"
                            title="Beleg löschen"
                            aria-label="Beleg löschen"
                        >
                            <Trash2Icon className="w-4 h-4" />
                        </button>
                    ) : (
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={isDeleting}
                                onClick={handleDeleteDocument}
                                className="px-3 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-500"
                            >
                                {isDeleting ? 'Lösche...' : 'Endgültig löschen'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setConfirmDelete(false)}
                                className="px-2.5 py-2.5 rounded-xl bg-zinc-800 text-zinc-400 text-xs font-bold"
                            >
                                Abbruch
                            </button>
                        </div>
                    )}

                    <div className="flex items-center gap-3 flex-1 justify-end">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-3 rounded-2xl text-xs font-bold uppercase tracking-wider text-zinc-400 hover:text-white hover:bg-zinc-900 transition-all"
                        >
                            Schließen
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={isSaving}
                            className="px-6 py-3.5 rounded-2xl bg-white text-zinc-950 hover:bg-zinc-200 font-black uppercase tracking-wider text-xs transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                            <SaveIcon className="w-4 h-4" />
                            {isSaving ? 'Speichere...' : 'Änderungen speichern'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
