import React, { useEffect, useRef, useState } from 'react';
import { Rnd } from 'react-rnd';
import * as ContextMenu from '@radix-ui/react-context-menu';
import { PdfDocumentState } from '../types/pdf-editor';

export function CanvasOverlay({ docState, setDocState }: { docState: PdfDocumentState, setDocState: React.Dispatch<React.SetStateAction<PdfDocumentState>> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const renderTaskRef = useRef<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let isCancelled = false;

    async function renderPage() {
      if (!docState.file || isCancelled) return;
      setLoading(true);

      try {
        const pdfjsLib = await import('pdfjs-dist');
        // Configure PDF.js worker to use local file, runs only on client
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const arrayBuffer = await docState.file.arrayBuffer();
        if (isCancelled) return;

        // Clone the buffer to a Uint8Array, as passing arrayBuffer directly sometimes causes 'detached buffer' or InvalidPDF exceptions after multiple reads over the same File object.
        const uint8Array = new Uint8Array(arrayBuffer);
        const pdf = await pdfjsLib.getDocument({ data: uint8Array }).promise;
        if (isCancelled) return;
        
        // Setup state if this is the first load
        if (docState.numPages !== pdf.numPages) {
          setDocState(prev => ({ ...prev, numPages: pdf.numPages }));
        }

        const page = await pdf.getPage(docState.currentPage);
        if (isCancelled) return;
        
        // Calculate scale to fit width/height roughly (simplified for demo)
        const viewport = page.getViewport({ scale: docState.scale || 1.5 });

        if (canvasRef.current) {
          const canvas = canvasRef.current;
          const context = canvas.getContext('2d');
          
          if (!context) return;
          
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          const renderContext = {
            canvasContext: context,
            viewport: viewport,
            canvas: canvas,
          };
          
          // Cancel previous render task if any
          if (renderTaskRef.current) {
            try {
              await renderTaskRef.current.cancel();
            } catch (err) {
              // Ignore cancellation errors
            }
          }

          const renderTask = page.render(renderContext);
          renderTaskRef.current = renderTask;
          
          await renderTask.promise;
          if (isCancelled) return;

          // EXTRACT TEXT & DOM OVERLAY LOGIC HERE
          let imageData: ImageData | null = null;
          try {
             imageData = context.getImageData(0, 0, canvas.width, canvas.height);
          } catch(e) {}

          const textContent = await page.getTextContent();
          const styles = textContent.styles;
          const nodes: import('../types/pdf-editor').OverlayNode[] = textContent.items.map((item: any, index: number) => {
            // item.transform is a 6-element matrix: [scaleX, skewY, skewX, scaleY, translateX, translateY]
            // We use viewport.transform to map PDF coordinates to the canvas viewport coordinates
            const transform = pdfjsLib.Util.transform(viewport.transform, item.transform);
            
            const fontSize = Math.sqrt(transform[0] * transform[0] + transform[1] * transform[1]);
            const x = transform[4];
            // PDF y-coordinate is bottom up, but after viewport transform it should be top down.
            // Due to the baseline, we adjust Y roughly to the top-left of the bounding box.
            const y = transform[5] - fontSize;

            const fontStyle = styles[item.fontName];
            const isBold = fontStyle?.fontFamily.toLowerCase().includes('bold') || item.fontName.toLowerCase().includes('bold');
            const isItalic = fontStyle?.fontFamily.toLowerCase().includes('italic') || item.fontName.toLowerCase().includes('italic') || fontStyle?.fontFamily.toLowerCase().includes('oblique') || item.fontName.toLowerCase().includes('oblique');

            // Calculate letter spacing roughly to fit the text into the exact width the PDF prescribed
            // Width from Transform vs string length.
            const canvasRenderedWidth = item.width * (docState.scale || 1.5);
            // We'll trust CSS text-align or we can compute an exact letter-spacing offset.
            // A simple approximation for UI is to pass the exact width and use justify or flex.
            // But we can approximate letterSpacing = (width - text_width_unspaced) / chars
            
            let bgColor = 'white';
            if (imageData) {
                // Sample 2px to the left and center-height to try to grab background color without hitting text ink.
                const pxX = Math.floor(Math.max(0, x - 2));
                const pxY = Math.floor(Math.max(0, Math.min(canvas.height - 1, y + fontSize / 2)));
                const idx = (pxY * canvas.width + pxX) * 4;
                const r = imageData.data[idx];
                const g = imageData.data[idx + 1];
                const b = imageData.data[idx + 2];
                // Check if valid color (ignore complete black 0,0,0 if it's hitting text somehow on edges, 
                // though that's risky. But let's just use whatever we grab and hex it)
                bgColor = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
            }

            return {
              id: `text-${docState.currentPage}-${index}`,
              type: 'text',
              box: {
                x,
                y,
                width: item.width * (docState.scale || 1.5), // Approximation assuming base width
                height: fontSize * 1.2, // Line height approximation
              },
              content: item.str,
              originalContent: item.str, // Store original content to detect edits
              backgroundColor: bgColor, // Assign computed pixel color
              fontSize: fontSize,
              fontFamily: item.fontName || 'sans-serif',
              isBold: isBold,
              isItalic: isItalic,
              letterSpacing: item.str.length > 1 ? Math.max(0, (canvasRenderedWidth - (fontSize * 0.5 * item.str.length)) / item.str.length) * 0.3 : 0, // Very rough generic heuristic
              originalBox: { x: item.transform[4], y: item.transform[5], width: item.width, height: item.height }
            };
          });

          // Removed automatic image extraction logic per user request.
          const imageNodes: import('../types/pdf-editor').OverlayNode[] = [];

          // Filter out empty spaces and update state safely avoiding infinite loops
          const validNodes = [...nodes.filter(n => n.content.trim() !== ''), ...imageNodes];

          setDocState(prev => {
            const currentNodes = prev.pages[docState.currentPage]?.nodes || [];
            
            if (currentNodes.length > 0) {
              // The page was already initialized with its valid baseScale and nodes.
              // We intentionally freeze the `baseScale`, `originalWidth`, and `originalHeight` permanently 
              // at their initial values so our CSS `transform: scale(zoomFactor)` maps pixel-perfectly without rewriting 500 coordinates organically.
              return prev;
            }
            
            // First time loading this page, inject the scraped text baseline nodes safely
            return {
              ...prev,
              pages: {
                ...prev.pages,
                [docState.currentPage]: {
                  nodes: validNodes,
                  originalWidth: viewport.width,
                  originalHeight: viewport.height,
                  baseScale: docState.scale || 1.5,
                }
              }
            };
          });
        }
      } catch (error: any) {
        if (error?.name === 'RenderingCancelledException') {
          // Ignore cancelled renders
          return;
        }
        console.error("Error rendering PDF:", error);
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    }

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch(e) {}
        renderTaskRef.current = null;
      }
    };
  }, [docState.file, docState.currentPage, docState.scale, setDocState]);

  const [contextMenuPosition, setContextMenuPosition] = useState({ x: 0, y: 0 });
  const [drawingId, setDrawingId] = useState<string | null>(null);
  const [isAdjustingImage, setIsAdjustingImage] = useState<string | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (docState.tool !== 'pen' && docState.tool !== 'eraser') return;
    e.preventDefault(); // prevent text selection while drawing
    
    const zoomFactor = (docState.scale || 1.5) / (docState.pages[docState.currentPage]?.baseScale || 1.5);
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left) / zoomFactor;
    const y = (e.clientY - rect.top) / zoomFactor;
    const id = `draw-${Date.now()}`;
    const newNode: import('../types/pdf-editor').OverlayNode = {
      id,
      type: 'drawing',
      box: { x, y, width: 0, height: 0 },
      content: '', // Drawing nodes don't need text content
      color: docState.tool === 'pen' ? '#000000' : '#ffffff',
      strokeWidth: docState.tool === 'pen' ? 3 : 15,
      points: [{ x, y }]
    };
    
    setDrawingId(id);
    
    setDocState(prev => {
      const page = prev.pages[prev.currentPage] || { nodes: [], originalWidth: 600, originalHeight: 800, baseScale: 1.5 };
      return {
        ...prev,
        pages: { ...prev.pages, [prev.currentPage]: { ...page, nodes: [...page.nodes, newNode] } }
      };
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawingId || (docState.tool !== 'pen' && docState.tool !== 'eraser')) return;
    e.preventDefault();
    
    const zoomFactor = (docState.scale || 1.5) / (docState.pages[docState.currentPage]?.baseScale || 1.5);
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = (e.clientX - rect.left) / zoomFactor;
    const y = (e.clientY - rect.top) / zoomFactor;
    
    setDocState(prev => {
      const page = prev.pages[prev.currentPage];
      return {
        ...prev,
        pages: {
          ...prev.pages,
          [prev.currentPage]: {
            ...page,
            nodes: page.nodes.map(n => 
              n.id === drawingId && n.points ? { ...n, points: [...n.points, { x, y }] } : n
            )
          }
        }
      };
    });
  };

  const handlePointerUp = () => {
    setDrawingId(null);
  };

  const handleAddCustomImage = () => {
    // Prompt the user to select an image, build a node and push it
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
            box: { x: contextMenuPosition.x, y: contextMenuPosition.y, width: 200, height: 200 },
            originalBox: { x: contextMenuPosition.x, y: contextMenuPosition.y, width: 200, height: 200 },
            content: result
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

  const handleAddCustomText = () => {
    const newNode: import('../types/pdf-editor').OverlayNode = {
      id: `custom-text-${Date.now()}`,
      type: 'text',
      box: { x: contextMenuPosition.x, y: contextMenuPosition.y, width: 150, height: 20 },
      originalBox: { x: contextMenuPosition.x, y: contextMenuPosition.y, width: 150, height: 20 },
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

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild
        onContextMenu={(e) => {
          if (!containerRef.current) return;
          const rect = containerRef.current.getBoundingClientRect();
          const zoomFactor = (docState.scale || 1.5) / (docState.pages[docState.currentPage]?.baseScale || 1.5);
          setContextMenuPosition({
            x: (e.clientX - rect.left) / zoomFactor,
            y: (e.clientY - rect.top) / zoomFactor
          });
        }}
      >
    <div 
      ref={containerRef}
      className="relative shadow-xl bg-white transition-all w-fit group" 
      style={{ minHeight: '800px', minWidth: '600px', userSelect: 'text', WebkitUserSelect: 'text', touchAction: 'none' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {loading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/50 backdrop-blur-sm">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-zinc-900"></div>
        </div>
      )}
      
      {/* 
        LAYER 1: The PDF Rendered via Canvas 
        This acts as the visual baseline. It's fully static.
      */}
      <canvas ref={canvasRef} className="block pointer-events-none" />

      {/*
        LAYER 2: The HTML/DOM Overlay 
        This overlay positions absolute React components/content-editable fields 
        precisely over original positions for interactions.
      */}
      <div 
        className="absolute top-0 left-0 pointer-events-none" 
        style={{ 
          zIndex: 10,
          width: `${docState.pages[docState.currentPage]?.originalWidth || 600}px`,
          height: `${docState.pages[docState.currentPage]?.originalHeight || 800}px`,
          transformOrigin: 'top left',
          transform: `scale(${(docState.scale || 1.5) / (docState.pages[docState.currentPage]?.baseScale || 1.5)})`
        }}
      >
        {docState.pages[docState.currentPage]?.nodes.map((node) => {
          const zoomFactor = (docState.scale || 1.5) / (docState.pages[docState.currentPage]?.baseScale || 1.5);
          if (node.type === 'drawing' && node.points) {
            const d = `M ${node.points.map(p => `${p.x},${p.y}`).join(' L ')}`;
            return (
              <svg key={node.id} className="absolute inset-0 pointer-events-none" width="100%" height="100%" style={{ zIndex: 15, overflow: 'visible' }}>
                <path d={d} fill="none" stroke={node.color || 'black'} strokeWidth={node.strokeWidth || 3} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            );
          }
          
          if (node.type === 'image') {
            const isImageSelected = docState.selectedNodeId === node.id;
            return (
              <Rnd
                key={node.id}
                scale={zoomFactor}
                size={{ width: node.box.width, height: node.box.height }}
                position={{ x: node.box.x, y: node.box.y }}
                onDragStart={() => setIsAdjustingImage(node.id)}
                onResizeStart={() => setIsAdjustingImage(node.id)}
                onDragStop={(e, d) => {
                  setIsAdjustingImage(null);
                  setDocState(prev => ({
                    ...prev,
                    pages: {
                      ...prev.pages,
                      [docState.currentPage]: {
                        ...prev.pages[docState.currentPage],
                        nodes: prev.pages[docState.currentPage].nodes.map(n => 
                          n.id === node.id ? { ...n, box: { ...n.box, x: d.x, y: d.y } } : n
                        )
                      }
                    }
                  }));
                }}
                onResizeStop={(e, direction, ref, delta, position) => {
                  setIsAdjustingImage(null);
                  setDocState(prev => ({
                    ...prev,
                    pages: {
                      ...prev.pages,
                      [docState.currentPage]: {
                        ...prev.pages[docState.currentPage],
                        nodes: prev.pages[docState.currentPage].nodes.map(n => 
                          n.id === node.id ? { 
                            ...n, 
                            box: { ...n.box, width: parseFloat(ref.style.width), height: parseFloat(ref.style.height), ...position } 
                          } : n
                        )
                      }
                    }
                  }));
                }}
                className={`absolute border-2 pointer-events-auto cursor-grab active:cursor-grabbing flex items-center justify-center overflow-hidden transition-opacity duration-150
                  ${isImageSelected ? 'border-blue-500 shadow-lg' : 'border-dashed border-transparent hover:border-blue-400'}
                  ${node.content ? '' : 'hover:bg-blue-500/20'}
                  ${isAdjustingImage === node.id ? 'opacity-40' : 'opacity-100'}
                `}
                style={{ backgroundColor: node.content ? 'white' : 'transparent', zIndex: isImageSelected ? 50 : 1 }}
                onClick={() => setDocState(prev => ({ ...prev, selectedNodeId: node.id }))}
              >
                {node.content ? (
                  <img src={node.content} alt="replacement" className="w-full h-full object-fill pointer-events-none" />
                ) : (
                  <span className="text-transparent hover:text-blue-700 bg-white/80 px-2 py-1 rounded text-xs font-bold font-sans pointer-events-none">
                    Replace Image
                  </span>
                )}
                {isImageSelected && !node.content && (
                  <input 
                    type="file" 
                    accept="image/*" 
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          const result = event.target?.result as string;
                          setDocState(prev => ({
                            ...prev,
                            pages: {
                              ...prev.pages,
                              [docState.currentPage]: {
                                ...prev.pages[docState.currentPage],
                                nodes: prev.pages[docState.currentPage].nodes.map(n => 
                                  n.id === node.id ? { ...n, content: result } : n
                                )
                              }
                            }
                          }));
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                  />
                )}
              </Rnd>
            );
          }

          const isSelected = docState.selectedNodeId === node.id;
          const isEdited = node.content !== node.originalContent || node.color !== undefined || node.fontSize !== node.originalBox?.height;
          const showSolid = isSelected || isEdited;

          return (
          <ContextMenu.Root key={node.id}>
          <ContextMenu.Trigger asChild>
          <div 
            key={`text-node-inner-${node.id}`}
            className={`absolute border pointer-events-auto cursor-text focus:outline-none whitespace-pre
              ${isSelected ? 'border-blue-500 ring-2 ring-blue-200 z-50 text-black' : 'border-transparent hover:border-blue-400 border-dashed'}
            `}
            style={{
              left: `${node.box.x}px`,
              top: `${node.box.y}px`,
              minWidth: `${node.box.width}px`,
              minHeight: `${node.box.height}px`,
              fontSize: `${node.fontSize}px`,
              fontWeight: node.isBold ? 'bold' : 'normal',
              fontStyle: node.isItalic ? 'italic' : 'normal',
              letterSpacing: `${node.letterSpacing || 0}px`,
              fontFamily: node.fontFamily,
              color: showSolid ? (node.color || 'black') : 'transparent',
              backgroundColor: showSolid ? (node.backgroundColor || (node.originalContent !== undefined ? 'white' : 'transparent')) : 'transparent',
              lineHeight: 1,
              transformOrigin: 'top left',
              userSelect: 'text',
              WebkitUserSelect: 'text',
              cursor: 'text'
            }}
            contentEditable
            suppressContentEditableWarning
            onPointerDown={(e) => e.stopPropagation()}
            onFocus={() => {
              if (docState.selectedNodeId !== node.id) {
                setDocState(prev => ({ ...prev, selectedNodeId: node.id }))
              }
            }}
            onBlur={(e) => {
              const newContent = e.currentTarget.textContent || '';
              setDocState(prev => ({
                ...prev,
                pages: {
                  ...prev.pages,
                  [docState.currentPage]: {
                    ...prev.pages[docState.currentPage],
                    nodes: prev.pages[docState.currentPage].nodes.map(n => 
                      n.id === node.id ? { ...n, content: newContent } : n
                    )
                  }
                }
              }));
            }}
          >
            {node.content}
          </div>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Content className="min-w-[150px] bg-white rounded-md p-1 shadow-md border border-zinc-200 z-50">
              <ContextMenu.Item className="px-3 py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded" onClick={() => document.execCommand('copy')}>
                Copy
              </ContextMenu.Item>
              <ContextMenu.Item className="px-3 py-1.5 cursor-pointer outline-none hover:bg-blue-500 hover:text-white rounded" onClick={() => document.execCommand('paste')}>
                Paste
              </ContextMenu.Item>
              <ContextMenu.Separator className="h-px bg-zinc-200 my-1" />
              <div className="px-3 py-1 text-xs text-zinc-500 font-medium">Background Color</div>
              <div className="flex gap-2 px-3 py-1.5">
                {[
                  { name: 'Transparent', value: 'transparent', class: 'bg-transparent border border-zinc-300' },
                  { name: 'White', value: 'white', class: 'bg-white border border-zinc-300' },
                  { name: 'Black', value: 'black', class: 'bg-black border border-black' },
                  { name: 'Yellow', value: '#fef08a', class: 'bg-yellow-200 border border-yellow-300' },
                  { name: 'Blue', value: '#bfdbfe', class: 'bg-blue-200 border border-blue-300' }
                ].map(color => (
                  <ContextMenu.Item 
                    key={color.value}
                    className={`w-6 h-6 rounded-full cursor-pointer outline-none hover:ring-2 ring-offset-1 ring-blue-500 ${color.class}`}
                    title={color.name}
                    onClick={() => {
                      setDocState(prev => ({
                        ...prev,
                        pages: {
                          ...prev.pages,
                          [docState.currentPage]: {
                            ...prev.pages[docState.currentPage],
                            nodes: prev.pages[docState.currentPage].nodes.map(n => 
                              n.id === node.id ? { ...n, backgroundColor: color.value } : n
                            )
                          }
                        }
                      }));
                    }}
                  />
                ))}
              </div>
              <ContextMenu.Separator className="h-px bg-zinc-200 my-1" />
              <ContextMenu.Item className="px-3 py-1.5 cursor-pointer outline-none text-red-600 hover:bg-red-500 hover:text-white rounded" onClick={() => {
                setDocState(prev => ({
                  ...prev,
                  pages: {
                    ...prev.pages,
                    [docState.currentPage]: {
                      ...prev.pages[docState.currentPage],
                      nodes: prev.pages[docState.currentPage].nodes.filter(n => n.id !== node.id)
                    }
                  }
                }));
              }}>
                Delete Text
              </ContextMenu.Item>
            </ContextMenu.Content>
          </ContextMenu.Portal>
          </ContextMenu.Root>
          );
        })}
      </div>
    </div>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="min-w-[150px] bg-white rounded-md overflow-hidden p-[5px] shadow-[0px_10px_38px_-10px_rgba(22,_23,_24,_0.35),_0px_10px_20px_-15px_rgba(22,_23,_24,_0.2)] border border-zinc-200 z-50 outline-none">
          <ContextMenu.Item 
            className="text-[13px] leading-none text-zinc-900 rounded-[3px] flex items-center h-[25px] px-[10px] relative select-none outline-none data-[disabled]:text-zinc-300 data-[disabled]:pointer-events-none data-[highlighted]:bg-blue-500 data-[highlighted]:text-white cursor-pointer"
            onClick={handleAddCustomText}
          >
            Insert Text
          </ContextMenu.Item>
          <ContextMenu.Item 
            className="text-[13px] leading-none text-zinc-900 rounded-[3px] flex items-center h-[25px] px-[10px] relative select-none outline-none data-[disabled]:text-zinc-300 data-[disabled]:pointer-events-none data-[highlighted]:bg-blue-500 data-[highlighted]:text-white cursor-pointer"
            onClick={handleAddCustomImage}
          >
            Insert / Replace Image
          </ContextMenu.Item>
          <ContextMenu.Separator className="h-[1px] bg-zinc-200 m-[5px]" />
          <ContextMenu.Item 
            className="text-[13px] leading-none text-red-600 rounded-[3px] flex items-center h-[25px] px-[10px] relative select-none outline-none data-[disabled]:text-zinc-300 data-[disabled]:pointer-events-none data-[highlighted]:bg-red-500 data-[highlighted]:text-white cursor-pointer"
            onClick={() => {
              if (docState.selectedNodeId) {
                setDocState(prev => ({
                  ...prev,
                  pages: {
                    ...prev.pages,
                    [docState.currentPage]: {
                      ...prev.pages[docState.currentPage],
                      nodes: prev.pages[docState.currentPage].nodes.filter(n => n.id !== docState.selectedNodeId)
                    }
                  },
                  selectedNodeId: null
                }));
              }
            }}
          >
            Delete Selected Node
          </ContextMenu.Item>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}