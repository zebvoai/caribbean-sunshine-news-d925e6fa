import { useState, useRef, useCallback } from "react";
import { Upload, Link, X, Image as ImageIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getProxiedAssetUrl } from "@/lib/networkProxy";
import { mirrorToBackup } from "@/lib/backupImage";
import { toast } from "sonner";

interface ImageUploaderProps {
  imageUrl: string;
  imageAlt: string;
  onImageUrlChange: (url: string) => void;
  onImageAltChange: (alt: string) => void;
}

const ImageUploader = ({
  imageUrl,
  imageAlt,
  onImageUrlChange,
  onImageAltChange,
}: ImageUploaderProps) => {
  const [tab, setTab] = useState<"upload" | "url">("upload");
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [urlInput, setUrlInput] = useState(imageUrl);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);

  const processFile = useCallback(async (file: File) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Only JPG, PNG, GIF, and WebP images are allowed");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be under 10MB");
      return;
    }

    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `articles/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

      console.log("[ImageUploader] Starting upload:", { name: file.name, size: file.size, type: file.type, path });

      const { data, error: uploadError } = await supabase.storage
        .from("article-images")
        .upload(path, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type,
        });

      if (uploadError) {
        console.error("[ImageUploader] Upload error:", uploadError);
        throw new Error(uploadError.message || "Upload failed");
      }

      console.log("[ImageUploader] Upload success:", data);

      const { data: urlData } = supabase.storage.from("article-images").getPublicUrl(path);
      console.log("[ImageUploader] Public URL:", urlData.publicUrl);
      onImageUrlChange(urlData.publicUrl);
      toast.success("Image uploaded successfully");

      // Mirror to backup storage (fire-and-forget, never blocks UI)
      void mirrorToBackup({
        file,
        path,
        primaryUrl: urlData.publicUrl,
        context: "article-cover",
      });
    } catch (err: any) {
      console.error("[ImageUploader] Error:", err);
      const message = err?.message || "Upload failed";
      if (message.includes("Failed to fetch") || message.includes("NetworkError")) {
        toast.error("Network error — check your connection and try again");
      } else if (message.includes("Payload too large")) {
        toast.error("Image is too large. Please use an image under 10MB");
      } else if (message.includes("mime") || message.includes("type")) {
        toast.error("Invalid file type. Use JPG, PNG, GIF, or WebP");
      } else {
        toast.error(`Upload failed: ${message}`);
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }, [onImageUrlChange]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    if (e.dataTransfer.types.includes("Files")) setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current === 0) setDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    dragCounter.current = 0;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setTab("upload");
      processFile(file);
    }
  };

  const handleUrlApply = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onImageUrlChange("");
      return;
    }
    if (trimmed.startsWith("data:")) {
      toast.error("Base64 image URLs are not supported. Please upload the image instead.");
      return;
    }
    onImageUrlChange(trimmed);
  };

  return (
    <div
      className="space-y-4 rounded-xl border border-border bg-background p-3 sm:p-4"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Drag overlay */}
      {dragging && (
        <div className="border-2 border-dashed border-primary rounded-lg p-8 flex flex-col items-center gap-2 bg-primary/10 animate-in fade-in duration-150">
          <Upload className="h-10 w-10 text-primary" />
          <span className="text-sm font-semibold text-primary">Drop image here</span>
          <span className="text-xs text-muted-foreground">JPG, PNG, GIF, WebP — max 10MB</span>
        </div>
      )}

      {!dragging && (
        <>
          {/* Preview */}
          {imageUrl && (
            <div className="relative rounded-lg overflow-hidden border border-border bg-muted">
              <img
                src={getProxiedAssetUrl(imageUrl)}
                alt={imageAlt || "Cover preview"}
                className="block w-full h-auto max-h-[28rem] object-contain bg-muted"
              />
              <button
                type="button"
                onClick={() => { onImageUrlChange(""); setUrlInput(""); }}
                aria-label="Remove cover image"
                className="absolute top-2 right-2 bg-background/80 rounded-full p-1 hover:bg-background transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Tabs */}
          <div className="flex gap-2 border-b border-border">
            <button
              type="button"
              onClick={() => setTab("upload")}
              className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
                tab === "upload"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Upload className="h-4 w-4" />
              Upload
            </button>
            <button
              type="button"
              onClick={() => setTab("url")}
              className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
                tab === "url"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Link className="h-4 w-4" />
              Paste URL
            </button>
          </div>

          {tab === "upload" ? (
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                className="hidden"
                onChange={handleFileUpload}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className={`w-full rounded-lg flex items-center justify-center gap-2 hover:border-primary hover:bg-primary/5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${imageUrl ? "border border-border p-3" : "border-2 border-dashed border-border p-8 flex-col"}`}
              >
                {uploading ? (
                  <>
                    <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <span className="text-sm font-medium text-foreground">Uploading… please wait</span>
                    <span className="text-xs text-muted-foreground">This may take a few seconds</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className={`${imageUrl ? "h-4 w-4" : "h-8 w-8"} text-muted-foreground`} />
                    <span className="text-sm font-medium text-foreground">{imageUrl ? "Replace cover image" : "Click or drag & drop image"}</span>
                    {!imageUrl && <span className="text-xs text-muted-foreground">JPG, PNG, GIF, WebP — max 10MB</span>}
                  </>
                )}
              </button>
            </div>
          ) : (
        <div className="flex gap-2">
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://example.com/image.jpg"
            className="flex-1 border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <button
            type="button"
            onClick={handleUrlApply}
            className="px-4 py-2 bg-primary text-primary-foreground text-sm rounded-md hover:bg-primary/90 transition-colors"
          >
            Apply
          </button>
        </div>
          )}

          {/* Alt text */}
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">
              Image Alt Text <span className="text-destructive">*</span>{" "}
              <span className="text-muted-foreground font-normal text-xs">(required for SEO & accessibility)</span>
            </label>
            <input
              type="text"
              value={imageAlt}
              onChange={(e) => onImageAltChange(e.target.value)}
              placeholder="Describe the image (e.g. 'Prime Minister Roosevelt Skerrit addressing parliament in Roseau')..."
              className={`w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                imageUrl && !imageAlt.trim() ? "border-destructive/60 bg-destructive/5" : "border-border"
              }`}
              aria-invalid={!!imageUrl && !imageAlt.trim()}
              required={!!imageUrl}
            />
            {imageUrl && !imageAlt.trim() && (
              <p className="text-[11px] text-destructive mt-1">
                Alt text is required whenever an image is set — describe the image in a short sentence.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ImageUploader;
