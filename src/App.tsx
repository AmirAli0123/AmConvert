
import { useRef, useState, useEffect } from "react";
import {
  ArrowDownUp,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  CloudUpload,
  File,
  FileAudio,
  FileImage,
  FileText,
  FileVideo,
  Files,
  Image as ImageIcon,
  FileArchive,
  CheckCircle2,
  LayoutDashboard,
  FolderOpen,
  History,
  Moon,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  Zap,
} from "lucide-react";
import "./App.css";
import JSZip from "jszip";
import { removeBackground } from "@imgly/background-removal";
import { GIFEncoder, quantize, applyPalette } from "gifenc";
import { convertFile, downloadBlob, type OutputFormat } from "./services/conversion";

type UploadedFile = {
  id: number;
  file: File;
};

type ConversionRecord = {
  id: number;
  name: string;
  format: string;
  size: number;
  createdAt: string;
};

const formats = [
  { name: "PDF", description: "Document", icon: FileText },
  { name: "PNG", description: "Image", icon: FileImage },
  { name: "JPG", description: "Image", icon: FileImage },
  { name: "WEBP", description: "Image", icon: FileImage },
  { name: "GIF", description: "Animation", icon: FileImage },
  { name: "Remove BG", description: "AI tool", icon: Sparkles },
];

function getFileIcon(name: string) {
  const ext = name.split(".").pop()?.toLowerCase();

  if (["png", "jpg", "jpeg", "webp", "svg", "gif"].includes(ext || ""))
    return FileImage;

  if (["mp4", "mov", "avi", "mkv", "webm"].includes(ext || ""))
    return FileVideo;

  if (["mp3", "wav", "ogg", "flac"].includes(ext || ""))
    return FileAudio;

  if (["pdf", "doc", "docx", "txt"].includes(ext || ""))
    return FileText;

  return File;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function createGifFromImages(
  files: File[],
  frameDelay: number,
  onProgress: (progress: number) => void
): Promise<{ blob: Blob; filename: string }> {
  if (files.length === 0) throw new Error("Add at least one image to create a GIF.");

  const imageFiles = files.filter((file) => file.type.startsWith("image/"));
  if (imageFiles.length !== files.length) {
    throw new Error("GIF creation supports image files only. Remove non-image files and try again.");
  }

  const bitmaps: ImageBitmap[] = [];
  try {
    for (let index = 0; index < imageFiles.length; index += 1) {
      bitmaps.push(await createImageBitmap(imageFiles[index]));
    }

    const first = bitmaps[0];
    const scale = Math.min(1, 1200 / Math.max(first.width, first.height));
    const width = Math.max(1, Math.round(first.width * scale));
    const height = Math.max(1, Math.round(first.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Your browser could not prepare the GIF canvas.");

    const encoder = GIFEncoder();
    for (let index = 0; index < bitmaps.length; index += 1) {
      const bitmap = bitmaps[index];
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      const fit = Math.min(width / bitmap.width, height / bitmap.height);
      const drawWidth = bitmap.width * fit;
      const drawHeight = bitmap.height * fit;
      const x = (width - drawWidth) / 2;
      const y = (height - drawHeight) / 2;
      context.drawImage(bitmap, x, y, drawWidth, drawHeight);

      const frame = context.getImageData(0, 0, width, height);
      const palette = quantize(frame.data, 256);
      const indexedFrame = applyPalette(frame.data, palette);
      encoder.writeFrame(indexedFrame, width, height, {
        palette,
        delay: frameDelay,
        repeat: index === 0 ? 0 : undefined,
        dispose: 2,
      });
      onProgress(Math.round(((index + 1) / bitmaps.length) * 100));
    }

    encoder.finish();
    const bytes = encoder.bytes();
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([buffer], { type: "image/gif" });
    const originalName = imageFiles[0].name.replace(/\.[^.]+$/, "");
    return { blob, filename: `${originalName || "AmConvert"}.gif` };
  } finally {
    bitmaps.forEach((bitmap) => bitmap.close());
  }
}

function App() {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [darkMode, setDarkMode] = useState(false);
  const [outputFormat, setOutputFormat] = useState("PDF");
  const [frameDelay, setFrameDelay] = useState(500);
  const [processedPreviewUrl, setProcessedPreviewUrl] = useState("");
  const [processedPreviewName, setProcessedPreviewName] = useState("");
  const [activeCategory, setActiveCategory] = useState("All tools");
  const [history, setHistory] = useState<ConversionRecord[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("amconvert.history") || "[]") as ConversionRecord[];
    } catch {
      return [];
    }
  });

  const [dragging, setDragging] = useState(false);
  const [activeNav, setActiveNav] = useState("Convert");
  const [search, setSearch] = useState("");
  const [isConverting, setIsConverting] = useState(false);
  const [conversionProgress, setConversionProgress] = useState(0);
  const [conversionMessage, setConversionMessage] = useState("");
  const [conversionError, setConversionError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    localStorage.setItem("amconvert.history", JSON.stringify(history));
  }, [history]);

  useEffect(() => () => {
    if (processedPreviewUrl) URL.revokeObjectURL(processedPreviewUrl);
  }, [processedPreviewUrl]);

  const addFiles = (selected: FileList | File[] | null) => {
    if (!selected) return;

    const incoming = Array.from(selected).map((file) => ({
      id: Date.now() + Math.random(),
      file,
    }));

    setFiles((current) => [...current, ...incoming]);
    setConversionMessage("");
    setConversionError("");
  };

  const removeFile = (id: number) => {
    setFiles((current) => current.filter((item) => item.id !== id));
  };

  const handleConvert = async () => {
    if (files.length === 0 || isConverting) return;

    setIsConverting(true);
    setConversionProgress(0);
    setConversionMessage("");
    setConversionError("");

    if (outputFormat === "Remove BG") {
      const imageFiles = files.map((item) => item.file);
      const nonImages = imageFiles.filter((file) => !file.type.startsWith("image/"));

      if (nonImages.length > 0) {
        setConversionError("Background removal supports image files only. Remove non-image files and try again.");
        setIsConverting(false);
        return;
      }

      try {
        const zip = new JSZip();
        const usedNames = new Set<string>();
        const records: ConversionRecord[] = [];
        let firstResult: { blob: Blob; filename: string } | null = null;

        for (let index = 0; index < imageFiles.length; index += 1) {
          const file = imageFiles[index];
          const resultBlob = await removeBackground(file, {
            progress: (_key, current, total) => {
              if (total > 0 && index === 0) {
                setConversionProgress(Math.min(40, Math.round((current / total) * 40)));
              }
            },
          });

          const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
          let filename = `${baseName}-no-bg.png`;
          let duplicateIndex = 2;
          while (usedNames.has(filename.toLowerCase())) {
            filename = `${baseName}-no-bg (${duplicateIndex}).png`;
            duplicateIndex += 1;
          }
          usedNames.add(filename.toLowerCase());

          if (!firstResult) firstResult = { blob: resultBlob, filename };
          if (imageFiles.length > 1) zip.file(filename, resultBlob);

          records.push({
            id: Date.now() + index,
            name: filename,
            format: "PNG · Transparent background",
            size: resultBlob.size,
            createdAt: new Date().toISOString(),
          });
          setConversionProgress(40 + Math.round(((index + 1) / imageFiles.length) * 55));
        }

        if (!firstResult) throw new Error("No image was processed.");

        if (imageFiles.length === 1) {
          downloadBlob(firstResult.blob, firstResult.filename);
        } else {
          const zipBlob = await zip.generateAsync({
            type: "blob",
            compression: "DEFLATE",
            compressionOptions: { level: 6 },
          });
          downloadBlob(zipBlob, `AmConvert-background-removed-${new Date().toISOString().replace(/[:.]/g, "-")}.zip`);
        }

        setHistory((current) => [...records, ...current]);
        setProcessedPreviewUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return URL.createObjectURL(firstResult!.blob);
        });
        setProcessedPreviewName(firstResult.filename);
        setConversionProgress(100);
        setConversionMessage(
          imageFiles.length === 1
            ? "Background removed. Your transparent PNG has been downloaded."
            : `Background removed from ${imageFiles.length} images and downloaded in a ZIP file.`
        );
      } catch (error) {
        setConversionError(error instanceof Error ? error.message : "Could not remove the image background.");
      } finally {
        setIsConverting(false);
      }
      return;
    }

    if (outputFormat === "GIF") {
      try {
        const result = await createGifFromImages(
          files.map((item) => item.file),
          frameDelay,
          setConversionProgress
        );
        downloadBlob(result.blob, result.filename);
        setHistory((current) => [
          {
            id: Date.now(),
            name: result.filename,
            format: "GIF",
            size: result.blob.size,
            createdAt: new Date().toISOString(),
          },
          ...current,
        ]);
        setConversionMessage(`GIF created from ${files.length} image${files.length === 1 ? "" : "s"} and downloaded successfully.`);
      } catch (error) {
        setConversionError(error instanceof Error ? error.message : "Could not create GIF.");
      } finally {
        setIsConverting(false);
      }
      return;
    }

    const failed: string[] = [];
    const newRecords: ConversionRecord[] = [];
    const convertedFiles: { filename: string; blob: Blob }[] = [];

    for (let index = 0; index < files.length; index += 1) {
      const { file } = files[index];

      try {
        const result = await convertFile(file, outputFormat.toLowerCase() as OutputFormat);
        convertedFiles.push({ filename: result.filename, blob: result.blob });

        newRecords.push({
          id: Date.now() + index,
          name: result.filename,
          format: outputFormat,
          size: result.blob.size,
          createdAt: new Date().toISOString(),
        });
      } catch (error) {
        failed.push(
          `${file.name}: ${error instanceof Error ? error.message : "Unknown conversion error"}`
        );
      }

      setConversionProgress(Math.round(((index + 1) / files.length) * 100));
    }

    if (convertedFiles.length === 1) {
      const singleFile = convertedFiles[0];
      downloadBlob(singleFile.blob, singleFile.filename);
      setHistory((current) => [...newRecords, ...current]);
      setConversionMessage(`${singleFile.filename} converted and downloaded successfully.`);
    } else if (convertedFiles.length > 1) {
      try {
        const zip = new JSZip();
        const usedNames = new Set<string>();

        convertedFiles.forEach(({ filename, blob }) => {
          let zipName = filename;
          const dot = zipName.lastIndexOf(".");
          const base = dot > 0 ? zipName.slice(0, dot) : zipName;
          const extension = dot > 0 ? zipName.slice(dot) : "";
          let duplicateIndex = 2;

          while (usedNames.has(zipName.toLowerCase())) {
            zipName = `${base} (${duplicateIndex})${extension}`;
            duplicateIndex += 1;
          }

          usedNames.add(zipName.toLowerCase());
          zip.file(zipName, blob);
        });

        const zipBlob = await zip.generateAsync({
          type: "blob",
          compression: "DEFLATE",
          compressionOptions: { level: 6 },
        });
        downloadBlob(zipBlob, `AmConvert-${new Date().toISOString().replace(/[:.]/g, "-")}.zip`);
        setHistory((current) => [...newRecords, ...current]);
        setConversionMessage(`${convertedFiles.length} files converted and packed into a ZIP file.`);
      } catch (error) {
        setConversionError(error instanceof Error ? error.message : "Could not create ZIP archive.");
      }
    }

    if (failed.length > 0) setConversionError(failed.join(" | "));
    if (convertedFiles.length === 0 && failed.length === 0) {
      setConversionError("No files were converted.");
    }

    setIsConverting(false);
  };

  const totalSize = files.reduce((sum, item) => sum + item.file.size, 0);

  const navItems = [
    { name: "Convert", icon: ArrowDownUp },
    { name: "My Files", icon: FolderOpen },
    { name: "History", icon: History },
    { name: "Settings", icon: Settings2 },
  ];

  const visibleFormats = formats.filter((format) => {
    if (activeCategory === "Images") return format.description === "Image" || format.name === "GIF" || format.name === "Remove BG";
    if (activeCategory === "Documents") return format.description === "Document";
    return true;
  });

  return (
    <div className={`app ${darkMode ? "dark" : "light"}`}>
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <aside className="dock">
        <div className="dock-brand" title="AmConvert">
          <ArrowDownUp size={23} />
        </div>

        <div className="dock-divider" />

        <nav className="dock-nav">
          {navItems.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={`dock-button ${activeNav === name ? "selected" : ""}`}
              onClick={() => setActiveNav(name)}
              title={name}
              aria-label={name}
            >
              <Icon size={20} />
              {activeNav === name && <span className="dock-indicator" />}
            </button>
          ))}
        </nav>

        <div className="dock-bottom">
          <button
            className="dock-button"
            onClick={() => setDarkMode(!darkMode)}
            title="Toggle theme"
          >
            {darkMode ? <Sun size={20} /> : <Moon size={20} />}
          </button>


          <div className="dock-avatar">A</div>
        </div>
      </aside>

      <main className="workspace">
        <header className="header">
          <div className="header-brand">
            <div className="mobile-brand-icon">
              <ArrowDownUp size={19} />
            </div>
            <div>
              <span className="header-brand-name">
                Am<span>Convert</span>
              </span>
              <span className="header-subtitle">YOUR FILE WORKSPACE</span>
            </div>
          </div>

          <div className="header-center">
            <div className="search-box">
              <Search size={16} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search your workspace..."
              />
              <span className="shortcut">⌘ K</span>
            </div>
          </div>

          <div className="header-actions">
            <div className="online-status">
              <span />
              All systems ready
            </div>
            <button
              className="header-theme"
              onClick={() => setDarkMode(!darkMode)}
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <div className="header-avatar">A</div>
          </div>
        </header>

        <nav className="mobile-nav" aria-label="Main navigation">
          {navItems.map(({ name, icon: Icon }) => (
            <button key={name} className={activeNav === name ? "active" : ""} onClick={() => setActiveNav(name)}>
              <Icon size={16} />{name}
            </button>
          ))}
        </nav>

        <div className="content">
          {activeNav === "Convert" && <div className="welcome-row">
            <div>
              <div className="welcome-tag">
                <Sparkles size={14} />
                SIMPLE. FAST. SECURE.
              </div>

              <h1>
                Make files
                <br />
                <span>work for you.</span>
              </h1>

              <p>
                Everything you need to convert and manage
                <br className="desktop-break" />
                your files, all in one beautiful workspace.
              </p>
            </div>

            <div className="hero-art">
              <div className="orb-ring ring-one" />
              <div className="orb-ring ring-two" />
              <div className="orb-ring ring-three" />

              <div className="glass-orb">
                <div className="orb-highlight" />
                <ArrowDownUp size={44} strokeWidth={1.5} />
              </div>

              <div className="floating-chip chip-one">
                <FileImage size={16} />
                <span>Images</span>
              </div>

              <div className="floating-chip chip-two">
                <FileText size={16} />
                <span>Documents</span>
              </div>

              <div className="floating-chip chip-three">
                <Zap size={15} />
                <span>Fast</span>
              </div>
            </div>
          </div>}

          {activeNav === "Convert" ? <div className="page-transition" key={activeNav}>
          <div className="workflow-steps">
            <div className="workflow-step active"><span>1</span><div><strong>Add files</strong><small>Choose what to convert</small></div></div>
            <div className="workflow-connector" />
            <div className={`workflow-step ${files.length ? "active" : ""}`}><span>2</span><div><strong>Choose format</strong><small>Pick your output type</small></div></div>
            <div className="workflow-connector" />
            <div className={`workflow-step ${conversionMessage ? "complete" : ""}`}><span>{conversionMessage ? <Check size={14} /> : "3"}</span><div><strong>Convert & save</strong><small>Download your result</small></div></div>
          </div>

          <div className="workspace-heading">
            <div>
              <span className="eyebrow">WORKSPACE / {activeNav.toUpperCase()}</span>
              <h2>{activeNav === "Convert" ? "File converter" : activeNav}</h2>
            </div>

            <div className="secure-pill">
              <ShieldCheck size={15} />
              Private workspace
            </div>
          </div>

          <section className="converter-layout">
            <div className="converter-main">
              <div
                className={`drop-card ${dragging ? "drag-active" : ""}`}
                onDragEnter={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragOver={(event) => event.preventDefault()}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                    setDragging(false);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  addFiles(event.dataTransfer.files);
                }}
                onClick={() => inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    inputRef.current?.click();
                  }
                }}
              >
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  hidden
                  onChange={(event) => {
                    addFiles(event.target.files);
                    event.target.value = "";
                  }}
                />

                <div className="drop-decoration decoration-a" />
                <div className="drop-decoration decoration-b" />

                <div className="upload-visual">
                  <div className="upload-visual-inner">
                    <CloudUpload size={34} strokeWidth={1.6} />
                  </div>
                  <div className="upload-sparkle sparkle-a">
                    <Sparkles size={15} />
                  </div>
                  <div className="upload-sparkle sparkle-b">
                    <Plus size={14} />
                  </div>
                </div>

                <h3>
                  {dragging ? "Drop your files here" : "Drop anything. Convert everything."}
                </h3>

                <p>
                  Drag and drop your files here, or{" "}
                  <span>browse your computer</span>
                </p>

                <button
                  className="browse-button"
                  onClick={(event) => {
                    event.stopPropagation();
                    inputRef.current?.click();
                  }}
                >
                  <FolderOpen size={16} />
                  Browse files
                  <ArrowRight size={15} />
                </button>

                <div className="drop-footer">
                  <span><ShieldCheck size={13} /> Secure file handling</span>
                  <i />
                  <span>Multiple files supported</span>
                </div>
              </div>

              <div className="selected-files">
                <div className="subsection-heading">
                  <div>
                    <h3>Selected files</h3>
                    <span>{files.length} files in this session</span>
                  </div>

                  {files.length > 0 && (
                    <button
                      className="text-button"
                      onClick={() => setFiles([])}
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {files.length === 0 ? (
                  <div className="files-empty">
                    <div className="empty-file-icon">
                      <File size={22} />
                    </div>
                    <div>
                      <strong>Your files will appear here</strong>
                      <p>Upload something to get started.</p>
                    </div>
                    <ArrowRight size={17} />
                  </div>
                ) : (
                  <div className="file-list">
                    {files
                      .filter(({ file }) =>
                        file.name.toLowerCase().includes(search.toLowerCase())
                      )
                      .map(({ id, file }) => {
                        const Icon = getFileIcon(file.name);

                        return (
                          <div className="file-row" key={id}>
                            <div className="file-type-icon">
                              <Icon size={20} />
                            </div>
                            <div className="file-row-info">
                              <strong>{file.name}</strong>
                              <span>{formatSize(file.size)}</span>
                            </div>
                            <span className="file-ready">
                              <Check size={13} />
                              Ready
                            </span>
                            <button
                              className="file-remove"
                              onClick={() => removeFile(id)}
                              aria-label="Remove file"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            </div>

            <aside className="converter-side">
              <div className="format-card">
                <div className="side-card-heading">
                  <div>
                    <span className="eyebrow">CUSTOMIZE</span>
                    <h3>Output format</h3>
                  </div>
                  <div className="settings-icon">
                    <Settings2 size={18} />
                  </div>
                </div>

                <p className="side-description">
                  Choose how you want your files to look.
                </p>

                <div className="category-heading">
                  <div><span className="eyebrow">BROWSE BY TYPE</span><strong>What are you converting?</strong></div>
                  <span className="category-hint">Choose a category</span>
                </div>
                <div className="category-tabs">
                  {["All tools", "Images", "Documents"].map((category) => (
                    <button key={category} className={activeCategory === category ? "active" : ""} onClick={() => { setActiveCategory(category); if (category === "Images") setOutputFormat("PNG"); if (category === "Documents") setOutputFormat("PDF"); }}>
                      {category === "Images" ? <ImageIcon size={14} /> : category === "Documents" ? <FileText size={14} /> : <LayoutDashboard size={14} />}
                      {category}
                      {category === "Images" && <small>5</small>}
                      {category === "Documents" && <small>1</small>}
                    </button>
                  ))}
                </div>

                <div className="format-grid">
                  {visibleFormats.map(({ name, description, icon: Icon }) => (
                    <button
                      key={name}
                      className={`format-option ${outputFormat === name ? "format-active" : ""}`}
                      onClick={() => {
                        setOutputFormat(name);
                        setProcessedPreviewUrl((current) => { if (current) URL.revokeObjectURL(current); return ""; });
                        setProcessedPreviewName("");
                        setConversionMessage("");
                        setConversionError("");
                      }}
                    >
                      <Icon size={21} />
                      <strong>{name}</strong>
                      <span>{description}</span>
                      {outputFormat === name && (
                        <span className="format-check"><Check size={11} /></span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="format-selected">
                  <span>Selected format</span>
                  <div>
                    <strong>{outputFormat === "Remove BG" ? "Transparent PNG" : outputFormat}</strong>
                    <ChevronDown size={15} />
                  </div>
                </div>

                {outputFormat === "GIF" && (
                  <div style={{ marginTop: 14 }}>
                    <label htmlFor="gif-frame-delay" style={{ display: "block", fontSize: 11, color: "var(--muted)", marginBottom: 7 }}>Frame duration</label>
                    <select
                      id="gif-frame-delay"
                      value={frameDelay}
                      onChange={(event) => setFrameDelay(Number(event.target.value))}
                      style={{ width: "100%", padding: "10px 12px", borderRadius: 12, border: "1px solid var(--line)", background: "var(--surface)", color: "var(--text)", font: "inherit", fontSize: 12 }}
                    >
                      <option value={100}>0.1 seconds — very fast</option>
                      <option value={250}>0.25 seconds — fast</option>
                      <option value={500}>0.5 seconds — normal</option>
                      <option value={1000}>1 second — slow</option>
                      <option value={1500}>1.5 seconds — very slow</option>
                    </select>
                    <p style={{ fontSize: 10, lineHeight: 1.5, color: "var(--muted)", margin: "7px 0 0" }}>Each selected image becomes one frame. Images are ordered as they appear in the file list.</p>
                  </div>
                )}

                {outputFormat === "Remove BG" && (
                  <div style={{ marginTop: 14 }}>
                    <div style={{ padding: "12px", borderRadius: 13, border: "1px solid var(--line)", background: "var(--surface)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                        <Sparkles size={16} style={{ color: "var(--mint-dark)" }} />
                        <strong style={{ fontSize: 12 }}>AI background removal</strong>
                      </div>
                      <p style={{ fontSize: 10, lineHeight: 1.6, color: "var(--muted)", margin: 0 }}>
                        The AI separates the main subject from the background and exports a real transparent PNG — not a crop or a white fill.
                      </p>
                    </div>
                    {processedPreviewUrl && (
                      <div style={{ marginTop: 12 }}>
                        <label style={{ display: "block", fontSize: 11, color: "var(--muted)", marginBottom: 7 }}>Transparent result preview</label>
                        <div style={{ padding: 12, borderRadius: 13, border: "1px solid var(--line)", backgroundColor: "var(--surface)", backgroundImage: "linear-gradient(45deg, var(--line) 25%, transparent 25%), linear-gradient(-45deg, var(--line) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--line) 75%), linear-gradient(-45deg, transparent 75%, var(--line) 75%)", backgroundSize: "16px 16px", backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0" }}>
                          <img src={processedPreviewUrl} alt="Image with transparent background" style={{ display: "block", maxWidth: "100%", maxHeight: 190, margin: "0 auto", objectFit: "contain" }} />
                        </div>
                        <p style={{ fontSize: 10, color: "var(--muted)", margin: "7px 0 0", overflowWrap: "anywhere" }}>{processedPreviewName}</p>
                      </div>
                    )}
                    <p style={{ fontSize: 10, lineHeight: 1.5, color: "var(--muted)", margin: "8px 0 0" }}>
                      The AI model is downloaded on first use (roughly 40–80 MB) and cached by your browser. Images are processed on your device.
                    </p>
                  </div>
                )}

                <button
                  className="browse-button"
                  style={{
                    width: "100%",
                    justifyContent: "center",
                    marginTop: 16,
                    opacity: files.length === 0 || isConverting ? 0.6 : 1,
                    cursor: files.length === 0 || isConverting ? "not-allowed" : "pointer",
                  }}
                  onClick={handleConvert}
                  disabled={files.length === 0 || isConverting}
                >
                  {isConverting ? (
                    <>
                      <span>{`Converting ${conversionProgress}%`}</span>
                    </>
                  ) : (
                    <>
                      <Zap size={16} />
                      {outputFormat === "GIF" ? "Create & download GIF" : outputFormat === "Remove BG" ? "Remove background & download" : files.length > 1 ? "Convert & download ZIP" : "Convert & download"}
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>

                <p style={{ fontSize: 10, lineHeight: 1.6, color: "var(--muted)", margin: "9px 0 0", textAlign: "center" }}>
                  {outputFormat === "GIF"
                    ? `${files.length} selected image${files.length === 1 ? "" : "s"} will become ${files.length === 1 ? "a still GIF" : "an animated GIF"}.`
                    : outputFormat === "Remove BG"
                      ? `${files.length} image${files.length === 1 ? "" : "s"} will be separated from their backgrounds and saved as transparent PNG${files.length === 1 ? "" : "s"}.`
                    : files.length > 1
                      ? `${files.length} files will be converted and bundled into one ZIP archive.`
                      : "Your converted file will be downloaded directly, without a ZIP archive."}
                </p>

                {isConverting && (
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={conversionProgress}
                    style={{
                      height: 5,
                      marginTop: 12,
                      overflow: "hidden",
                      borderRadius: 10,
                      background: "var(--line)",
                    }}
                  >
                    <div
                      style={{
                        width: `${conversionProgress}%`,
                        height: "100%",
                        borderRadius: 10,
                        background: "var(--mint-dark)",
                        transition: "width .2s ease",
                      }}
                    />
                  </div>
                )}

                {conversionMessage && (
                  <p role="status" style={{ color: "var(--mint-dark)", fontSize: 10, lineHeight: 1.6, margin: "12px 0 0" }}>
                    <Check size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
                    {conversionMessage}
                  </p>
                )}

                {conversionError && (
                  <p role="alert" style={{ color: "#d66b75", fontSize: 10, lineHeight: 1.6, margin: "10px 0 0" }}>
                    {conversionError}
                  </p>
                )}
              </div>

              <div className="privacy-card">
                <div className="privacy-icon">
                  <ShieldCheck size={21} />
                </div>
                <div>
                  <strong>Your files stay yours.</strong>
                  <p>
                    AmConvert prioritizes browser-based processing
                    to keep your files private.
                  </p>
                </div>
              </div>

              <div className="stats-card">
                <div className="stats-heading">
                  <Clock3 size={16} />
                  <span>SESSION OVERVIEW</span>
                </div>

                <div className="stat-line">
                  <span>Selected files</span>
                  <strong>{files.length}</strong>
                </div>

                <div className="stat-line">
                  <span>Total size</span>
                  <strong>{formatSize(totalSize)}</strong>
                </div>

                <div className="stat-line">
                  <span>Output format</span>
                  <strong>{outputFormat}</strong>
                </div>
              </div>
            </aside>
          </section>

          </div> : activeNav === "My Files" ? <section className="page-transition library-page" key={activeNav}>
            <div className="workspace-heading page-heading">
              <div><span className="eyebrow">YOUR WORKSPACE / LIBRARY</span><h2>My files</h2><p>Files you have added in this session.</p></div>
              <button className="browse-button" onClick={() => setActiveNav("Convert")}><Plus size={15} /> Go to converter</button>
            </div>
            <div className="library-summary"><div><Files size={19}/><span><strong>{files.length}</strong><small>Files in this session</small></span></div><div><FileArchive size={19}/><span><strong>{formatSize(totalSize)}</strong><small>Total file size</small></span></div></div>
            {files.length ? <div className="library-list">{files.filter(({file}) => file.name.toLowerCase().includes(search.toLowerCase())).map(({id,file}) => { const Icon = getFileIcon(file.name); return <div className="library-file" key={id}><div className="file-type-icon"><Icon size={20}/></div><div className="file-row-info"><strong>{file.name}</strong><span>{formatSize(file.size)}</span></div><span className="file-ready"><Check size={13}/> Added</span><button className="file-remove" onClick={() => removeFile(id)} aria-label="Remove file"><Trash2 size={16}/></button></div>; })}</div> : <div className="empty-panel"><div className="empty-file-icon"><FolderOpen size={24}/></div><h3>Your library is empty</h3><p>Add files in the converter and they will appear here.</p><button className="browse-button" onClick={() => setActiveNav("Convert")}>Go to converter <ArrowRight size={15}/></button></div>}
          </section> : activeNav === "History" ? <section className="page-transition history-page" key={activeNav}>
            <div className="workspace-heading page-heading"><div><span className="eyebrow">YOUR WORKSPACE / ACTIVITY</span><h2>Conversion history</h2><p>A record of files converted on this browser.</p></div>{history.length > 0 && <button className="text-button" onClick={() => setHistory([])}>Clear history</button>}</div>
            {history.length ? <div className="history-list">{history.map((item) => <div className="history-item" key={item.id}><div className="history-icon"><CheckCircle2 size={20}/></div><div className="file-row-info"><strong>{item.name}</strong><span>{item.format} · {formatSize(item.size)} · {new Date(item.createdAt).toLocaleString()}</span></div><span className="history-success">Completed</span></div>)}</div> : <div className="empty-panel"><div className="empty-file-icon"><History size={24}/></div><h3>No conversions yet</h3><p>Once you convert a file, its result will be recorded here.</p><button className="browse-button" onClick={() => setActiveNav("Convert")}>Start converting <ArrowRight size={15}/></button></div>}
          </section> : <section className="page-transition settings-page" key={activeNav}>
            <div className="workspace-heading page-heading"><div><span className="eyebrow">PREFERENCES</span><h2>Settings</h2><p>Customize your AmConvert workspace.</p></div></div>
            <div className="settings-panel"><div className="settings-row"><div className="settings-row-icon"><Settings2 size={19}/></div><div><strong>Appearance</strong><p>Switch between light and dark workspace themes.</p></div><button className="theme-switch" onClick={() => setDarkMode((value) => !value)}>{darkMode ? "Dark mode" : "Light mode"}<span>{darkMode ? <Moon size={14}/> : <Sun size={14}/>}</span></button></div><div className="settings-row"><div className="settings-row-icon"><ShieldCheck size={19}/></div><div><strong>Privacy</strong><p>Files are processed in your browser whenever supported.</p></div><span className="privacy-status">Browser-first</span></div></div>
          </section>}

          <footer className="footer">
            <div className="footer-brand">
              <div className="footer-logo">
                <ArrowDownUp size={14} />
              </div>
              <strong>AmConvert</strong>
              <span>© 2026</span>
            </div>

            <span>Made With <span aria-label="love" role="img">♥</span> By AmirAli</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;
