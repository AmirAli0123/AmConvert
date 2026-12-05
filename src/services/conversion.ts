
import { jsPDF } from "jspdf";

export type OutputFormat = "png" | "jpg" | "webp" | "pdf";

const MIME_TYPES: Record<OutputFormat, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  pdf: "application/pdf",
};

function getOutputName(file: File, format: OutputFormat): string {
  const name = file.name.replace(/\.[^/.]+$/, "");
  return `${name}.${format}`;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not convert image."));
      },
      mimeType,
      quality
    );
  });
}

async function convertImage(
  file: File,
  format: "png" | "jpg" | "webp"
): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file.");
  }

  const bitmap = await createImageBitmap(file);

  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Could not initialize image processor.");
    }

    // JPG does not support transparency.
    if (format === "jpg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    context.drawImage(bitmap, 0, 0);

    return await canvasToBlob(canvas, MIME_TYPES[format]);
  } finally {
    bitmap.close();
  }
}

async function imageToPDF(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file.");
  }

  const bitmap = await createImageBitmap(file);

  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Could not initialize image processor.");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);

    const imageData = canvas.toDataURL("image/jpeg", 0.95);

    const pdf = new jsPDF({
      orientation: bitmap.width > bitmap.height ? "landscape" : "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 10;

    const maxWidth = pageWidth - margin * 2;
    const maxHeight = pageHeight - margin * 2;

    const ratio = Math.min(
      maxWidth / bitmap.width,
      maxHeight / bitmap.height
    );

    const width = bitmap.width * ratio;
    const height = bitmap.height * ratio;

    const x = (pageWidth - width) / 2;
    const y = (pageHeight - height) / 2;

    pdf.addImage(imageData, "JPEG", x, y, width, height);

    return pdf.output("blob");
  } finally {
    bitmap.close();
  }
}

async function textToPDF(file: File): Promise<Blob> {
  const content = await file.text();

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const margin = 15;
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const maxWidth = pageWidth - margin * 2;
  const lineHeight = 7;

  const lines = pdf.splitTextToSize(content, maxWidth);

  let y = margin;

  for (const line of lines) {
    if (y + lineHeight > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }

    pdf.text(line, margin, y);
    y += lineHeight;
  }

  return pdf.output("blob");
}

export async function convertFile(
  file: File,
  format: OutputFormat
): Promise<{ blob: Blob; filename: string }> {
  let blob: Blob;

  if (format === "pdf") {
    if (file.type.startsWith("image/")) {
      blob = await imageToPDF(file);
    } else if (
      file.type === "text/plain" ||
      file.name.toLowerCase().endsWith(".txt")
    ) {
      blob = await textToPDF(file);
    } else {
      throw new Error("This file type cannot currently be converted to PDF.");
    }
  } else {
    blob = await convertImage(file, format);
  }

  return {
    blob,
    filename: getOutputName(file, format),
  };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
