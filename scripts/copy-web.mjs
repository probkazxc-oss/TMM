import { mkdir, copyFile, cp } from "node:fs/promises";

const files = [
  "index.html",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "sw.js"
];

await mkdir("www", { recursive: true });
for (const file of files) {
  await copyFile(file, `www/${file}`);
}

// Wallpaper images must be bundled into the Android WebView assets.
await cp("assets", "www/assets", { recursive: true });

console.log("TMM web assets and wallpapers copied to www/");
