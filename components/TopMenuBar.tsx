import React, { useState, useEffect } from 'react';
import * as Menubar from '@radix-ui/react-menubar';
import * as Dialog from '@radix-ui/react-dialog';
import { Undo, Redo, Settings } from 'lucide-react';
import { exportModifiedPdf } from '../lib/pdfExport';
import { PdfDocumentState } from '../types/pdf-editor';

type TopMenuBarProps = {
  docState: PdfDocumentState;
  setDocState: React.Dispatch<React.SetStateAction<PdfDocumentState>>;
  handleUndo: () => void;
  handleRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
};

export function TopMenuBar({ docState, setDocState, handleUndo, handleRedo, canUndo, canRedo }: TopMenuBarProps) {
  const [shortcuts, setShortcuts] = useState({
    undo: 'z',
    redo: 'y',
    export: 'e',
    text: 't',
    image: 'i'
  });
  
  const [isShortcutDialogOpen, setShortcutDialogOpen] = useState(false);

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Detect if user is focused on an input so we don't trigger editor shortcuts
      const target = e.target as HTMLElement;
      if (target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === shortcuts.undo.toLowerCase()) { e.preventDefault(); handleUndo(); }
        if (e.key.toLowerCase() === shortcuts.redo.toLowerCase()) { e.preventDefault(); handleRedo(); }
        if (e.key.toLowerCase() === shortcuts.export.toLowerCase()) { e.preventDefault(); handleExport(); }
      } else {
        if (e.key.toLowerCase() === shortcuts.text.toLowerCase()) { e.preventDefault(); insertText(); }
        if (e.key.toLowerCase() === shortcuts.image.toLowerCase()) { e.preventDefault(); insertImage(); }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [docState, shortcuts, handleUndo, handleRedo]);

  const handleExport = async () => {
    if (!docState.file) return;
    const blob = await exportModifiedPdf(docState);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'exported-document.pdf';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const insertText = () => {
    const newNode: import('../types/pdf-editor').OverlayNode = {
      id: `text-${Date.now()}`,
      type: 'text',
      box: { x: 50, y: 50, width: 150, height: 20 },
      originalBox: { x: 50, y: 50, width: 150, height: 20 },
      content: 'New Text',
      fontSize: 16,
      fontFamily: 'sans-serif'
    };
    setDocState(prev => ({
      ...prev,
      pages: {
        ...prev.pages,
        [docState.currentPage]: {
          ...prev.pages[docState.currentPage],
          nodes: [...(prev.pages[docState.currentPage]?.nodes || []), newNode]
        }
      }
    }));
  };

  const insertImage = () => {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/*';
    fileInput.onchange = (e: any) => {
      const file = e.target.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          const newNode: import('../types/pdf-editor').OverlayNode = {
            id: `img-${Date.now()}`,
            type: 'image',
            box: { x: 100, y: 100, width: 150, height: 150 },
            originalBox: { x: 100, y: 100, width: 150, height: 150 },
            content: event.target?.result as string
          };
          setDocState(prev => ({
            ...prev,
            pages: {
              ...prev.pages,
              [docState.currentPage]: {
                ...prev.pages[docState.currentPage],
                nodes: [...(prev.pages[docState.currentPage]?.nodes || []), newNode]
              }
            }
          }));
        };
        reader.readAsDataURL(file);
      }
    };
    fileInput.click();
  };

  const handleOpenPdf = () => {
    setDocState({
      file: null,
      numPages: 0,
      currentPage: 1,
      scale: 1,
      pages: {},
      selectedNodeId: null,
    });
  };

  const updateShortcut = (action: keyof typeof shortcuts, keyId: string) => {
    setShortcuts(s => ({ ...s, [action]: keyId }));
  };

  return (
    <div className="flex bg-white h-[54px] border-b border-zinc-200 px-3 items-center justify-between text-sm font-medium z-20 text-zinc-900 w-full relative">
      <div className="flex items-center space-x-4">
        <img src="/pdfglint.png" alt="PDF Glint" className="h-7 ml-2 rounded" />
        <Menubar.Root className="flex items-center">
          <Menubar.Menu>
          <Menubar.Trigger className="px-3 py-1.5 rounded outline-none hover:bg-zinc-100 data-[state=open]:bg-zinc-100 cursor-pointer transition text-zinc-900">File</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content className="min-w-[220px] bg-white border border-zinc-200 rounded-md shadow-md p-1 z-50 text-zinc-900">
              <Menubar.Item onClick={handleOpenPdf} className="px-3 py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded transition">Open PDF...</Menubar.Item>
              <Menubar.Item onClick={handleExport} className="px-3 flex justify-between items-center py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded transition">
                <span>Export PDF</span> <span className="opacity-60 text-xs">Ctrl+{shortcuts.export.toUpperCase()}</span>
              </Menubar.Item>
              <Menubar.Separator className="h-px bg-zinc-200 my-1"/>
              <Menubar.Item onClick={handlePrint} className="px-3 py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded transition">Print</Menubar.Item>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>

        <Menubar.Menu>
          <Menubar.Trigger className="px-3 py-1.5 rounded outline-none hover:bg-zinc-100 data-[state=open]:bg-zinc-100 cursor-pointer transition text-zinc-900">Edit</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content className="min-w-[220px] bg-white border border-zinc-200 rounded-md shadow-md p-1 z-50 text-zinc-900">
              <Menubar.Item disabled={!canUndo} onClick={handleUndo} className="px-3 flex justify-between items-center py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded data-[disabled]:opacity-50 transition">
                <span>Undo</span> <span className="opacity-60 text-xs">Ctrl+{shortcuts.undo.toUpperCase()}</span>
              </Menubar.Item>
              <Menubar.Item disabled={!canRedo} onClick={handleRedo} className="px-3 flex justify-between items-center py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded data-[disabled]:opacity-50 transition">
                <span>Redo</span> <span className="opacity-60 text-xs">Ctrl+{shortcuts.redo.toUpperCase()}</span>
              </Menubar.Item>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>

        <Menubar.Menu>
          <Menubar.Trigger className="px-3 py-1.5 rounded outline-none hover:bg-zinc-100 data-[state=open]:bg-zinc-100 cursor-pointer transition text-zinc-900">Insert</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content className="min-w-[220px] bg-white border border-zinc-200 rounded-md shadow-md p-1 z-50 text-zinc-900">
              <Menubar.Item onClick={insertText} className="flex justify-between items-center px-3 py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded transition">
                <span>Text Box</span> <span className="opacity-60 text-xs">{shortcuts.text.toUpperCase()}</span>
              </Menubar.Item>
              <Menubar.Item onClick={insertImage} className="flex justify-between items-center px-3 py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded transition">
                <span>Image</span> <span className="opacity-60 text-xs">{shortcuts.image.toUpperCase()}</span>
              </Menubar.Item>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
        
        <Menubar.Menu>
          <Menubar.Trigger className="px-3 py-1.5 rounded outline-none hover:bg-zinc-100 data-[state=open]:bg-zinc-100 cursor-pointer transition text-zinc-900">Help</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content className="min-w-[220px] bg-white border border-zinc-200 rounded-md shadow-md p-1 z-50 text-zinc-900">
              <Menubar.Item onClick={() => window.open('https://github.com/mozilla/pdf.js', '_blank')} className="px-3 py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded">Documentation</Menubar.Item>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
      </Menubar.Root>
      </div>

      {/* Embedded Action Icons inside the MenuBar directly */}
      <div className="flex items-center gap-1">
        <button 
          onClick={handleUndo} 
          disabled={!canUndo}
          className="p-2 rounded hover:bg-zinc-100 disabled:opacity-30 transition cursor-pointer disabled:cursor-auto"
          title={`Undo (Ctrl+${shortcuts.undo})`}
        >
          <Undo size={16} />
        </button>
        <button 
          onClick={handleRedo} 
          disabled={!canRedo}
          className="p-2 rounded hover:bg-zinc-100 disabled:opacity-30 transition cursor-pointer disabled:cursor-auto"
          title={`Redo (Ctrl+${shortcuts.redo})`}
        >
          <Redo size={16} />
        </button>
        <div className="w-[1px] h-5 bg-zinc-300 mx-2" />
        <button 
          onClick={() => setShortcutDialogOpen(true)}
          className="p-2 rounded hover:bg-zinc-100 transition cursor-pointer"
          title="Customize Shortcuts"
        >
          <Settings size={16} />
        </button>
      </div>

      <Dialog.Root open={isShortcutDialogOpen} onOpenChange={setShortcutDialogOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-40 backdrop-blur-sm" />
          <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white rounded-xl shadow-xl w-[90vw] max-w-md p-6 z-50 focus:outline-none">
            <Dialog.Title className="text-xl font-bold mb-4">Customize Keyboard Shortcuts</Dialog.Title>
            <div className="space-y-4 mb-6">
              {Object.entries(shortcuts).map(([action, key]) => (
                <div key={action} className="flex justify-between items-center border-b border-zinc-100 pb-2">
                  <span className="capitalize font-medium text-zinc-700">{action}</span>
                  <div className="flex items-center gap-2">
                    {['undo', 'redo', 'export'].includes(action) && <span className="text-xs font-mono bg-zinc-100 px-1 rounded text-zinc-500">Ctrl +</span>}
                    <input 
                      type="text" 
                      maxLength={1} 
                      value={key} 
                      onChange={(e) => updateShortcut(action as any, e.target.value)}
                      className="w-8 h-8 text-center border rounded bg-zinc-50 uppercase font-mono shadow-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Dialog.Close asChild>
                <button className="px-4 py-2 bg-blue-600 text-white rounded font-medium hover:bg-blue-700 transition">Save & Close</button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

    </div>
  );
}
