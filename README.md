# AmConvert

<p align="center">
  <strong>A modern, browser-first file conversion toolkit.</strong><br />
  Convert, process, and organize files with a clean interface — while keeping control of your files.
</p>

<p align="center">
  <a href="https://github.com/AmirAli0123/AmConvert"><img src="https://img.shields.io/badge/status-in%20development-14b8a6?style=for-the-badge" alt="Project status" /></a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
</p>

---

## Overview

**AmConvert** is a web-based toolkit for everyday file conversion and processing. It brings common file tasks together in one place, with a focus on a simple workflow, a polished interface, and browser-side processing wherever practical.

> **Live demo:** Coming soon — deployment has not been configured yet.

## Features

- **Image conversion** — convert between PNG, JPG, and WEBP.
- **Document creation** — create PDF files from images and text.
- **GIF maker** — build animated GIFs from multiple images and adjust frame speed.
- **Background removal** — remove image backgrounds with an AI-powered browser library.
- **Batch processing** — process multiple files and download results together as a ZIP archive.
- **File previews** — preview supported files before processing.
- **Conversion history** — keep a local history in the current browser.
- **Drag and drop** — add files quickly using the drop zone or file picker.
- **Personalization** — switch between light and dark themes and adjust app settings.

## Privacy-first approach

AmConvert is designed to perform supported conversions in the browser instead of uploading user files to an AmConvert-owned application server.

- Conversion history is stored locally in the browser (localStorage).
- Browser-local history is separate between browser profiles and devices.
- Some processing features may download required libraries or AI models when first used.
- If you deploy your own instance, review the hosting provider's privacy terms and configure the deployment accordingly.

## Tech stack

| Technology | Purpose |
| --- | --- |
| React | User interface |
| TypeScript | Type safety |
| Vite | Development server and production build |
| Framer Motion | Interface animations |
| jsPDF | PDF generation |
| JSZip | Batch downloads |
| gifenc | GIF encoding |
| @imgly/background-removal | Background removal |
| Lucide React | Icons |

## Getting started

### Requirements

- Node.js (current LTS recommended)
- npm

### Installation

```bash
git clone https://github.com/AmirAli0123/AmConvert.git
cd AmConvert
npm install
npm run dev
```

Vite will print a local development URL in the terminal (usually http://localhost:5173).

### Production build

```bash
npm run build
npm run preview
```

The production-ready files are generated in the dist/ directory.

## Deployment

AmConvert is a Vite application and can be deployed to static hosting providers that support Node-based builds.

| Setting | Value |
| --- | --- |
| Build command | npm run build |
| Output directory | dist |
| Production branch | main |

A public demo URL will be added here after deployment is completed.

## Project structure

```text
src/
├── assets/       # Static assets
├── components/   # Reusable UI components
├── context/      # React context
├── hooks/        # Custom hooks
├── layouts/      # Application layouts
├── pages/        # App pages
├── services/     # Conversion and processing logic
├── styles/       # Shared styles
├── types/        # TypeScript declarations
├── utils/        # Utilities
├── App.tsx
└── main.tsx
```

## Current status

AmConvert is under active development. Features, supported formats, and the interface may change as the project evolves.

## Contributing

Suggestions and bug reports are welcome. Since this repository is currently private, access is limited to invited collaborators.

## License

No license has been specified yet. All rights are reserved unless the repository owner states otherwise.
