import { mkdir, copyFile } from "node:fs/promises";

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
console.log("TMM web assets copied to www/");
