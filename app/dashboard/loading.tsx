import { Skeleton } from "../components/ui/Skeleton";

export default function DashboardLoading() {
    return (
        <div className="flex-1 p-4 lg:p-8 space-y-8 min-h-screen">
            {/* Header Skeleton */}
            <div className="flex justify-between items-center mb-10">
                <div>
                    <Skeleton className="h-8 w-48 mb-2" />
                    <Skeleton className="h-4 w-64" />
                </div>
                <div className="flex items-center gap-3">
                    <Skeleton className="h-10 w-32 rounded-xl" />
                    <Skeleton className="h-10 w-10 rounded-xl" />
                </div>
            </div>

            {/* Stats Cards Skeleton */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {[...Array(4)].map((_, i) => (
                    <div key={i} className="p-6 bg-zinc-900/50 rounded-2xl border border-white/5">
                        <Skeleton className="h-4 w-24 mb-4" />
                        <Skeleton className="h-8 w-32" />
                    </div>
                ))}
            </div>

            {/* Main Content Area Skeleton */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                    <Skeleton className="h-[400px] w-full rounded-3xl" />
                </div>
                <div>
                    <Skeleton className="h-[400px] w-full rounded-3xl" />
                </div>
            </div>
        </div>
    );
}
