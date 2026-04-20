import React from 'react';
import { PdfDocumentState } from '../types/pdf-editor';

export function Sidebar({ docState, setDocState }: { docState: PdfDocumentState, setDocState: React.Dispatch<React.SetStateAction<PdfDocumentState>> }) {
  return (
    <aside className="w-64 border-r border-zinc-200 bg-white shadow-sm flex flex-col z-10">
      <div className="p-4 border-b border-zinc-100 font-semibold tracking-tight text-zinc-800">
        Pages
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Placeholder thumbnails */}
        {Array.from({ length: docState.numPages || 1 }).map((_, i) => (
          <div 
            key={i} 
            className={`cursor-pointer rounded border-2 shadow-sm transition p-2 
              ${docState.currentPage === i + 1 ? 'border-blue-500 bg-blue-50' : 'border-zinc-200 hover:border-zinc-300'}`}
            onClick={() => setDocState(prev => ({ ...prev, currentPage: i + 1 }))}
          >
            <div className="h-32 bg-white flex items-center justify-center text-zinc-400 font-mono text-sm shadow-inner rounded-sm">
              Page {i + 1}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
