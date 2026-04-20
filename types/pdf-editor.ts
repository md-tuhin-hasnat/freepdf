export interface Position {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface BoundingBox extends Position, Size {}

export type ElementType = 'text' | 'image' | 'icon' | 'drawing';

export interface OverlayNode {
  id: string;
  type: ElementType;
  box: BoundingBox;
  content: string; // Text content or image/icon URL
  originalContent?: string; // The original text from the PDF
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  color?: string;
  backgroundColor?: string;
  rotation?: number;
  opacity?: number;
  originalBox?: BoundingBox; // For scaling logic on export
  isBold?: boolean;
  isItalic?: boolean;
  letterSpacing?: number;
  points?: Position[]; // For drawings
  strokeWidth?: number;
}

export interface PdfDocumentState {
  file: File | null;
  numPages: number;
  currentPage: number;
  scale: number;
  pages: {
    [pageIndex: number]: {
      nodes: OverlayNode[];
      originalWidth: number;
      originalHeight: number;
      baseScale: number;
    }
  };
  selectedNodeId: string | null;
  tool?: 'select' | 'text' | 'image' | 'pen' | 'eraser';
}
