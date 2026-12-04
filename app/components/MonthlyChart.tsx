'use client';

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface ChartProps {
    data: { name: string; value: number }[];
}

export default function MonthlyChart({ data }: ChartProps) {
    return (
        <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                <BarChart data={data} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                    <XAxis
                        dataKey="name"
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#a1a1aa', fontSize: 12 }}
                        dy={8}
                    />
                    <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fill: '#71717a', fontSize: 11 }}
                        unit="€"
                    />
                    <Tooltip
                        cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                        formatter={(val) => [`${Number(val).toFixed(2)} €`, 'Ausgaben']}
                        contentStyle={{
                            backgroundColor: '#09090b',
                            borderRadius: '12px',
                            border: '1px solid rgba(255,255,255,0.1)',
                            color: '#fafafa',
                            fontSize: '12px'
                        }}
                    />
                    <Bar
                        dataKey="value"
                        fill="#6366f1"
                        radius={[8, 8, 0, 0]}
                        barSize={38}
                    />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}
