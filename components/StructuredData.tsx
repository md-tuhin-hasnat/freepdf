import React from 'react';

export function StructuredData() {
  const softwareApp = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "PdfGlint",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "Web Browser",
    "url": "https://pdfglint.mdtuhinhasnat.online",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD",
      "description": "Free and Open Source Software"
    },
    "description": "An open source, lightning-fast web-based PDF editor specializing in replacing and inserting images.",
    "softwareVersion": "0.1.0"
  };

  const faqData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "How to replace an image in a PDF?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Simply load your PDF in PdfGlint, select the 'Insert Image' tool, and place your new picture over the document canvas. Export it securely and you're done!"
        }
      },
      {
        "@type": "Question",
        "name": "Is PdfGlint free to use?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes, PdfGlint is 100% free and open-source. Your files are processed entirely in your web browser."
        }
      }
    ]
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApp) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqData) }} />
    </>
  );
}