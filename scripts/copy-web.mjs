import { mkdir, copyFile, cp } from "node:fs/promises";
import { build } from "esbuild";

const files = [
  "index.html",
  "styles.css",
  "appearance.js",
  "network-preferences.js",
  "voice-message-utils.js",
  "tactical-map-utils.js",
  "tactical-map.js",
  "image-optimizer.js",
  "message-utils.js",
  "chat-preferences.js",
  "native-gallery.js",
  "app.js",
  "manifest.webmanifest",
  "sw.js",
  "app-version.js",
  "updater.js"
];

await mkdir("www", { recursive: true });

// Generate version metadata from package.json so the profile and APK share one source.
const packageJson = JSON.parse(await (await import("node:fs/promises")).readFile("package.json", "utf8"));
await (await import("node:fs/promises")).writeFile("www/app-version.json", JSON.stringify({ version: packageJson.version }, null, 2) + "\n");
for (const file of files) {
  await copyFile(file, `www/${file}`);
}

// Bundle the native TMM updater plugin proxy for Capacitor 8.
await build({ entryPoints: ["native-updater-bridge.js"], outfile: "www/native-updater-bridge.js", bundle: true, format: "iife", platform: "browser", target: ["es2020"] });

// Bundle the native TMM gallery plugin proxy for Capacitor 8.
await build({ entryPoints: ["native-gallery-bridge.js"], outfile: "www/native-gallery-bridge.js", bundle: true, format: "iife", platform: "browser", target: ["es2020"] });

// Bundle the native Capacitor Push Notifications bridge for the static WebView app.
await build({
  entryPoints: ["push.js"],
  outfile: "www/push.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: ["es2020"],
});

// Wallpaper images must be bundled into the Android WebView assets.
await cp("assets", "www/assets", { recursive: true });

console.log("TMM web assets, native push bridge and wallpapers copied to www/");


// Bundle Supabase locally so app startup and offline launch do not depend on a CDN.
await build({
  stdin: {
    contents: 'import { createClient } from "@supabase/supabase-js";\nwindow.supabase = { createClient };',
    resolveDir: process.cwd(),
    sourcefile: "supabase-client-entry.js",
  },
  outfile: "www/supabase-client.js",
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
});

