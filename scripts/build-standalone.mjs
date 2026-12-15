// يبني: (1) dist/USE PLAYER.html — ملف واحد مستقل. (2) dist/pages — نسخة الاستضافة (PWA) لـ GitHub Pages.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const run = (c) => execSync(c, { stdio: "inherit" });
fs.rmSync("dist", { recursive: true, force: true });
run("npx vite build --config vite.config.mts --mode embed");
fs.copyFileSync("dist/embed/embed.html", "dist/USE PLAYER.html");
run("npx vite build --config vite.config.mts --mode pages");

const pages = "dist/pages";
fs.copyFileSync("dist/USE PLAYER.html", path.join(pages, "USE PLAYER.html"));
fs.copyFileSync(path.join(pages, "index.html"), path.join(pages, "404.html"));
fs.writeFileSync(path.join(pages, ".nojekyll"), "");
const walk = (d, acc = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc);
    else acc.push(path.relative(pages, p).split(path.sep).join("/"));
  }
  return acc;
};
const skip = new Set(["sw.js", "precache.json", "404.html", ".nojekyll", "USE PLAYER.html"]);
const list = walk(pages).filter((f) => !skip.has(f)).map((f) => encodeURI(f));
fs.writeFileSync(path.join(pages, "precache.json"), JSON.stringify(list));
const size = (f) => (fs.statSync(f).size / 1048576).toFixed(2) + " MB";
console.log("USE PLAYER.html:", size("dist/USE PLAYER.html"), "| pages files:", list.length);
