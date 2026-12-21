/* TMM Image Optimizer
 * Client-side image preparation for the Messenger.
 * The source File is never modified. Only the returned Blob may be uploaded.
 */
(function installTmmImageOptimizer(root) {
  "use strict";

  const QUALITY = 0.90;
  const QUALITY_PERCENT = 90;
  const MAX_DIMENSION = 1600;
  const MAX_INPUT_BYTES = 20 * 1024 * 1024;
  const SUPPORTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
  const PREFIX = "TMM Image Optimizer: ";

  function fail(message) {
    throw new Error(PREFIX + message);
  }

  function canvasToBlob(canvas, mimeType, quality) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob(blob => {
          if (!blob) {
            reject(new Error(PREFIX + "Не удалось создать обработанную копию. Оригинал не отправлен."));
            return;
          }
          resolve(blob);
        }, mimeType, quality);
      } catch {
        reject(new Error(PREFIX + "Не удалось обработать фотографию. Оригинал не отправлен."));
      }
    });
  }

  async function optimize(file) {
    if (!file || typeof file.size !== "number" || typeof file.type !== "string") {
      fail("Не удалось прочитать выбранный файл.");
    }
    if (!SUPPORTED_TYPES.has(file.type.toLowerCase())) {
      fail("Поддерживаются только JPG, PNG и WebP. Оригинал не отправлен.");
    }
    if (file.size <= 0) {
      fail("Файл пустой или повреждён.");
    }
    if (file.size > MAX_INPUT_BYTES) {
      fail("Исходный файл больше 20 МБ. Выбери фотографию меньшего размера.");
    }
    if (typeof root.createImageBitmap !== "function") {
      fail("Обработчик изображений недоступен в этой версии Android System WebView. Оригинал не отправлен.");
    }
    if (!root.document?.createElement) {
      fail("Не удалось запустить обработчик изображений.");
    }

    let bitmap = null;
    let canvas = null;

    try {
      bitmap = await root.createImageBitmap(file, { imageOrientation: "from-image" });
      const sourceWidth = Number(bitmap.width);
      const sourceHeight = Number(bitmap.height);
      if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) {
        fail("Не удалось определить размеры фотографии.");
      }

      const scale = Math.min(1, MAX_DIMENSION / Math.max(sourceWidth, sourceHeight));
      const outputWidth = Math.max(1, Math.round(sourceWidth * scale));
      const outputHeight = Math.max(1, Math.round(sourceHeight * scale));

      canvas = root.document.createElement("canvas");
      canvas.width = outputWidth;
      canvas.height = outputHeight;

      const context = canvas.getContext("2d", { alpha: file.type !== "image/jpeg" });
      if (!context) {
        fail("Не удалось подготовить изображение.");
      }

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, outputWidth, outputHeight);

      bitmap.close?.();
      bitmap = null;

      // PNG stays lossless. JPEG and WebP use the fixed encoder quality of 90.
      const quality = file.type === "image/png" ? undefined : QUALITY;
      const candidate = await canvasToBlob(canvas, file.type, quality);

      if (candidate.type !== file.type) {
        fail("Этот формат не поддерживается обработчиком на устройстве. Оригинал не отправлен.");
      }
      if (candidate.size <= 0) {
        fail("Обработанная копия получилась пустой. Оригинал не отправлен.");
      }

      // A larger re-encoded image is not an optimization. Keep the original bytes
      // only in this explicit no-savings case, not as a recovery path after errors.
      const noSavings = candidate.size >= file.size;
      const blob = noSavings ? file : candidate;
      const savedBytes = Math.max(0, file.size - blob.size);

      return Object.freeze({
        blob,
        originalBytes: file.size,
        optimizedBytes: blob.size,
        savedBytes,
        savedPercent: file.size ? Math.round((savedBytes / file.size) * 1000) / 10 : 0,
        originalWidth: sourceWidth,
        originalHeight: sourceHeight,
        width: noSavings ? sourceWidth : outputWidth,
        height: noSavings ? sourceHeight : outputHeight,
        quality: file.type === "image/png" ? null : QUALITY_PERCENT,
        qualitySetting: QUALITY_PERCENT,
        optimized: !noSavings,
        reason: noSavings ? "no_savings" : "compressed",
        mimeType: file.type
      });
    } catch (error) {
      if (error?.message?.startsWith(PREFIX)) throw error;
      fail("Не удалось обработать фотографию. Оригинал не отправлен.");
    } finally {
      try { bitmap?.close?.(); } catch {}
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  }

  root.TMMImageOptimizer = Object.freeze({
    optimize,
    quality: QUALITY_PERCENT,
    maxDimension: MAX_DIMENSION,
    maxInputBytes: MAX_INPUT_BYTES
  });
})(typeof window !== "undefined" ? window : globalThis);
