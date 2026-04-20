import { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'PDF Glint Editor',
    short_name: 'PDFGlint',
    description: 'A lightning fast, offline capable web-based PDF Editor.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#27272a',
    icons: [
      {
        src: '/pdfglint.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/pdfglint.png',
        sizes: '512x512',
        type: 'image/png',
      }
    ],
  }
}
