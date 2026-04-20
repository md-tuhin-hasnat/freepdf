import React, { useState } from 'react';
import { Type, Image as ImageIcon, Download, Settings, Loader2, ZoomIn, ZoomOut, Eraser, PenTool } from 'lucide-react';
import { PdfDocumentState } from '../types/pdf-editor';
import { exportModifiedPdf } from '../lib/pdfExport';

export function Toolbar({ docState, setDocState }: { docState: PdfDocumentState, setDocState: React.Dispatch<React.SetStateAction<PdfDocumentState>> }) {
  const [isExporting, setIsExporting] = useState(false);

  const exportPDF = async () => {
    if (!docState.file) return;
    
    try {
      setIsExporting(true);
      const blob = await exportModifiedPdf(docState);
      
      // Create a download link for the Blob
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `edited_${docState.file.name || 'document.pdf'}`;
      document.body.appendChild(a);
      a.click();
      
      // Cleanup
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export failed:", error);
      alert("Failed to export PDF.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleZoomIn = () => {
    setDocState(prev => ({ ...prev, scale: Math.min(prev.scale + 0.25, 3) }));
  };

  const handleZoomOut = () => {
    setDocState(prev => ({ ...prev, scale: Math.max(prev.scale - 0.25, 0.5) }));
  };

  const setTool = (tool: 'select' | 'text' | 'image' | 'pen' | 'eraser') => {
    setDocState(prev => ({ ...prev, tool }));
    
    if (tool === 'text') {
      const newNode: import('../types/pdf-editor').OverlayNode = {
        id: `custom-text-${Date.now()}`,
        type: 'text',
        box: { x: 100, y: 100, width: 150, height: 20 },
        originalBox: { x: 100, y: 100, width: 150, height: 20 },
        content: 'New Text',
        fontSize: 16,
        fontFamily: 'sans-serif'
      };
      setDocState(prev => {
        const page = prev.pages[prev.currentPage] || { nodes: [], originalWidth: 600, originalHeight: 800, baseScale: 1.5 };
        return {
          ...prev,
          tool: 'select', // Revert to select after adding
          pages: {
            ...prev.pages,
            [prev.currentPage]: {
              ...page,
              nodes: [...page.nodes, newNode]
            }
          }
        };
      });
    }

    if (tool === 'image') {
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.onchange = (e: any) => {
        const file = e.target.files?.[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (event) => {
            const result = event.target?.result as string;
            const newNode: import('../types/pdf-editor').OverlayNode = {
              id: `custom-img-${Date.now()}`,
              type: 'image',
              box: { x: 100, y: 100, width: 200, height: 200 },
              originalBox: { x: 100, y: 100, width: 200, height: 200 },
              content: result
            };
            setDocState(prev => {
              const page = prev.pages[prev.currentPage] || { nodes: [], originalWidth: 600, originalHeight: 800, baseScale: 1.5 };
              return {
                ...prev,
                tool: 'select',
                pages: {
                  ...prev.pages,
                  [prev.currentPage]: {
                    ...page,
                    nodes: [...page.nodes, newNode]
                  }
                }
              };
            });
          };
          reader.readAsDataURL(file);
        }
      };
      fileInput.click();
    }
  };

  return (
    <header className="h-14 bg-white border-b border-zinc-200 shadow-sm flex items-center justify-between px-6 z-10">
      <div className="flex items-center space-x-2 text-zinc-600">
        <button onClick={handleZoomOut} className="p-2 hover:bg-zinc-100 rounded-md transition" title="Zoom Out">
          <ZoomOut size={18} />
        </button>
        <div className="text-sm font-medium w-12 text-center">{Math.round(docState.scale * 100)}%</div>
        <button onClick={handleZoomIn} className="p-2 hover:bg-zinc-100 rounded-md transition" title="Zoom In">
          <ZoomIn size={18} />
        </button>
        
        <div className="w-px h-6 bg-zinc-200 mx-2"></div>

        <button onClick={() => setTool('text')} className="p-2 hover:bg-zinc-100 rounded-md transition disabled:opacity-50" title="Add Text">
          <Type size={18} />
        </button>
        <button onClick={() => setTool('image')} className="p-2 hover:bg-zinc-100 rounded-md transition disabled:opacity-50" title="Add Image">
          <ImageIcon size={18} />
        </button>
        
        <div className="w-px h-6 bg-zinc-200 mx-2"></div>

        <button onClick={() => setTool('pen')} className={`p-2 rounded-md transition disabled:opacity-50 ${docState.tool === 'pen' ? 'bg-zinc-800 text-white' : 'hover:bg-zinc-100 text-zinc-600'}`} title="Pen Tool">
          <PenTool size={18} />
        </button>
        <button onClick={() => setTool('eraser')} className={`p-2 rounded-md transition disabled:opacity-50 ${docState.tool === 'eraser' ? 'bg-zinc-800 text-white' : 'hover:bg-zinc-100 text-zinc-600'}`} title="Eraser Tool">
          <Eraser size={18} />
        </button>

        <div className="w-px h-6 bg-zinc-200 mx-2"></div>
        <div className="text-sm font-medium">Page {docState.currentPage} of {docState.numPages || 1}</div>
      </div>
      <div>
        <button 
          onClick={exportPDF}
          disabled={!docState.file || isExporting}
          className="flex items-center space-x-2 bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-400 text-white px-4 py-2 rounded-md text-sm font-medium shadow transition"
        >
          {isExporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          <span>{isExporting ? "Exporting..." : "Export"}</span>
        </button>
      </div>
    </header>
  );
}
