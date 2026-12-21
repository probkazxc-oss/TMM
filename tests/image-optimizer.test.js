const test = require("node:test");
const assert = require("node:assert/strict");

require("../image-optimizer.js");

const optimizer = globalThis.TMMImageOptimizer;
const originalCreateImageBitmap = globalThis.createImageBitmap;
const originalDocument = globalThis.document;

function fakeFile(size = 4000, type = "image/jpeg") {
  return { size, type, name: "photo.jpg" };
}

function installImageMocks({ outputSize = 1000, outputType, decodeError, blobError = false } = {}) {
  const calls = { options: null, mimeType: null, quality: null, draw: null, closed: 0, canvasWidthAfter: null, canvasHeightAfter: null };
  globalThis.createImageBitmap = async (_file, options) => {
    calls.options = options;
    if (decodeError) throw decodeError;
    return {
      width: 4000,
      height: 2000,
      close() { calls.closed += 1; }
    };
  };
  globalThis.document = {
    createElement(name) {
      assert.equal(name, "canvas");
      const canvas = {
        width: 0,
        height: 0,
        getContext(kind, options) {
          assert.equal(kind, "2d");
          calls.contextOptions = options;
          return {
            imageSmoothingEnabled: false,
            imageSmoothingQuality: "low",
            drawImage(_bitmap, x, y, width, height) {
              calls.draw = { x, y, width, height };
            }
          };
        },
        toBlob(callback, mimeType, quality) {
          calls.mimeType = mimeType;
          calls.quality = quality;
          if (blobError) {
            callback(null);
            return;
          }
          callback(new Blob([new Uint8Array(outputSize)], { type: outputType || mimeType }));
        }
      };
      const originalToBlob = canvas.toBlob.bind(canvas);
      canvas.toBlob = (callback, mimeType, quality) => {
        originalToBlob(callback, mimeType, quality);
        calls.canvasWidthAfter = canvas.width;
        calls.canvasHeightAfter = canvas.height;
      };
      return canvas;
    }
  };
  return calls;
}

test.afterEach(() => {
  if (originalCreateImageBitmap === undefined) delete globalThis.createImageBitmap;
  else globalThis.createImageBitmap = originalCreateImageBitmap;
  if (originalDocument === undefined) delete globalThis.document;
  else globalThis.document = originalDocument;
});

test("uses fixed JPEG quality 90 and downsizes without changing the source", async () => {
  const calls = installImageMocks({ outputSize: 900 });
  const source = fakeFile(4000, "image/jpeg");
  const result = await optimizer.optimize(source);

  assert.equal(calls.quality, 0.9);
  assert.equal(calls.mimeType, "image/jpeg");
  assert.deepEqual(calls.options, { imageOrientation: "from-image" });
  assert.deepEqual(calls.draw, { x: 0, y: 0, width: 1600, height: 800 });
  assert.equal(result.blob.size, 900);
  assert.equal(result.optimized, true);
  assert.equal(result.quality, 90);
  assert.equal(source.size, 4000);
  assert.equal(calls.closed, 1);
});

test("keeps original bytes when re-encoding does not save space", async () => {
  installImageMocks({ outputSize: 5000 });
  const source = fakeFile(4000, "image/jpeg");
  const result = await optimizer.optimize(source);

  assert.equal(result.blob, source);
  assert.equal(result.optimized, false);
  assert.equal(result.reason, "no_savings");
  assert.equal(result.savedBytes, 0);
});

test("keeps PNG lossless and does not pass a lossy quality value", async () => {
  const calls = installImageMocks({ outputSize: 700 });
  const result = await optimizer.optimize(fakeFile(2000, "image/png"));

  assert.equal(calls.mimeType, "image/png");
  assert.equal(calls.quality, undefined);
  assert.equal(result.quality, null);
  assert.equal(result.blob.type, "image/png");
});

test("does not fall back to the original when decoding fails", async () => {
  installImageMocks({ decodeError: new Error("decode failed") });
  const source = fakeFile(4000, "image/jpeg");

  await assert.rejects(
    optimizer.optimize(source),
    /Не удалось обработать фотографию\. Оригинал не отправлен/
  );
});

test("does not fall back to the original when encoding fails", async () => {
  installImageMocks({ blobError: true });
  const source = fakeFile(4000, "image/jpeg");

  await assert.rejects(
    optimizer.optimize(source),
    /Не удалось создать обработанную копию\. Оригинал не отправлен/
  );
});

test("rejects unsupported formats and oversized source files", async () => {
  await assert.rejects(optimizer.optimize(fakeFile(1000, "image/gif")), /Поддерживаются только JPG, PNG и WebP/);
  await assert.rejects(optimizer.optimize(fakeFile(20 * 1024 * 1024 + 1)), /больше 20 МБ/);
});
