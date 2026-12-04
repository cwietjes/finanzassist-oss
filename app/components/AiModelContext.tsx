'use client';

import { createContext, useContext } from 'react';

/**
 * Name des aktiven lokalen KI-Modells (aus OLLAMA_MODEL auf dem Server),
 * damit die Oberfläche nicht einen fest eingetragenen Namen zeigt.
 */
const AiModelContext = createContext<string>('lokale KI');

export function AiModelProvider({ model, children }: { model: string; children: React.ReactNode }) {
    return <AiModelContext.Provider value={model}>{children}</AiModelContext.Provider>;
}

export function useAiModelName(): string {
    return useContext(AiModelContext);
}
