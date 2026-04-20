"use client";

import React, { useState, useCallback, useEffect } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, FileText, Type, Image as ImageIcon, Settings, Download, Loader2 } from "lucide-react";
import { PdfDocumentState } from "../types/pdf-editor";
import { get, set } from 'idb-keyval';

// Components
import { Toolbar } from "../components/Toolbar";
import { Sidebar } from "../components/Sidebar";
import { CanvasOverlay } from "../components/CanvasOverlay";
import { TopMenuBar } from "../components/TopMenuBar";
import { StructuredData } from "../components/StructuredData";
import Image from "next/image";

export default function EditorPage() {
  const [isLoaded, setIsLoaded] = useState(false);
  const [docState, setDocStateRaw] = useState<PdfDocumentState>({
    file: null,
    numPages: 0,
    currentPage: 1,
    scale: 1,
    pages: {},
    selectedNodeId: null,
    tool: 'select',
  });

  const [history, setHistory] = useState<PdfDocumentState[]>([]);
  const [future, setFuture] = useState<PdfDocumentState[]>([]);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        
        setDocStateRaw(prev => {
          // Determine zoom direction and intensity (for fluid trackpad / mousewheel differences)
          const dir = -(e.deltaY * 0.005);
          const newScale = Math.min(Math.max(prev.scale + dir, 0.5), 4.0); // Allow scale up to 4x, down to 0.5x
          const nextState = { ...prev, scale: newScale };
          
          return nextState;
        });
      }
    };
    
    // Add passive false to prevent browser default zoom mechanics
    window.addEventListener('wheel', handleWheel, { passive: false });
    
    return () => {
      window.removeEventListener('wheel', handleWheel);
    };
  }, []);

  useEffect(() => {
    get<PdfDocumentState>('freepdf-state')
      .then((savedState) => {
        if (savedState && savedState.file) {
          setDocStateRaw(savedState);
        }
      })
      .catch(console.error)
      .finally(() => setIsLoaded(true));
  }, []);

  // Automatically wrap setDocState to populate history buffers
  const setDocState = useCallback((action: React.SetStateAction<PdfDocumentState>) => {
    setDocStateRaw(prev => {
      const nextState = typeof action === 'function' ? action(prev) : action;
      set('freepdf-state', nextState).catch(console.error);
      
      // Simple debounce to prevent history bloat on minor changes can be added. 
      // For now we just push the snapshot directly for functional safety
      setHistory(h => [...h, prev]);
      setFuture([]);
      return nextState;
    });
  }, []);

  const handleUndo = useCallback(() => {
    if (history.length > 0) {
      const prev = history[history.length - 1];
      setHistory(h => h.slice(0, -1));
      setFuture(f => [docState, ...f]);
      setDocStateRaw(prev);
      set('freepdf-state', prev).catch(console.error);
    }
  }, [docState, history]);

  const handleRedo = useCallback(() => {
    if (future.length > 0) {
      const next = future[0];
      setFuture(f => f.slice(1));
      setHistory(h => [...h, docState]);
      setDocStateRaw(next);
      set('freepdf-state', next).catch(console.error);
    }
  }, [docState, future]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      setDocState((prev) => ({ ...prev, file: acceptedFiles[0] }));
    }
  }, [setDocState]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "application/pdf": [".pdf"] },
    multiple: false,
  });

  if (!isLoaded) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-zinc-50">
        <Loader2 className="h-10 w-10 animate-spin text-zinc-400" />
      </div>
    );
  }

  if (!docState.file) {
    return (
      <main className="flex flex-col h-screen items-center justify-center bg-zinc-50 font-sans px-4">
        <StructuredData />
        <article className="mt-8 mb-12 flex flex-col items-center">
          <Image src="/pdfglint.png" alt="PdfGlint the open-source web-based PDF image replacing editor logo" width={96} height={96} className="mb-6 shadow-sm rounded-2xl" priority />
          <h1 className="text-4xl text-center md:text-5xl font-extrabold mb-4 text-zinc-800 tracking-tight">PdfGlint Editor</h1>
          <h2 className="text-xl md:text-2xl text-center font-medium text-zinc-600 max-w-2xl text-balance">The fastest way to insert pictures and replace images in a PDF document free online.</h2>
        </article>
        
        <div
          {...getRootProps()}
          className={`w-full max-w-xl p-12 text-center rounded-2xl border-2 border-dashed transition-colors cursor-pointer shadow-sm
            ${isDragActive ? "border-blue-500 bg-blue-50" : "border-zinc-300 bg-white hover:border-zinc-400"}`}
        >
          <input {...getInputProps()} />
          <UploadCloud className="mx-auto h-16 w-16 text-zinc-400 mb-6" />
          <h3 className="text-xl font-bold text-zinc-700">
            Select a PDF document
          </h3>
          <p className="mt-3 text-sm text-zinc-500 px-6 leading-relaxed">
            Drag & drop a PDF file here, or click to browse.
            Everything is processed securely on your client.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="flex flex-col h-screen w-full bg-zinc-100 overflow-hidden font-sans">
      <TopMenuBar 
        docState={docState} 
        setDocState={setDocState} 
        handleUndo={handleUndo} 
        handleRedo={handleRedo} 
        canUndo={history.length > 0} 
        canRedo={future.length > 0} 
      />
      <div className="flex flex-1 overflow-hidden relative">
        <Sidebar docState={docState} setDocState={setDocState} />

        <div className="flex-1 flex flex-col relative">
          <Toolbar docState={docState} setDocState={setDocState} />

          <main className="flex-1 overflow-auto flex justify-center p-8 bg-zinc-200 shadow-inner">
            <CanvasOverlay docState={docState} setDocState={setDocState} />
          </main>
        </div>
      </div>
    </div>
  );
}
