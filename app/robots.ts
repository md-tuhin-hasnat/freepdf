import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/user/', '/private/', '*?token='],
    },
    sitemap: 'https://pdfglint.mdtuhinhasnat.online/sitemap.xml',
  }
}