// Turns the artwork from Figma into paths that React Native can draw.
// Run after changing packages/ui/assets: node scripts/marks.mjs
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const read = (folder) => {
  const root = new URL(`../../../packages/ui/assets/${folder}/`, import.meta.url);
  return readdirSync(root).map((file) => {
    const svg = readFileSync(new URL(file, root), "utf8");
    const art = svg.replace(/<defs>[\s\S]*<\/defs>/, "");
    const paths = [...art.matchAll(/ d="([^"]+)"/g)].map(([, path]) => path);
    if (paths.length === 0) throw new Error(`No paths in ${file}`);
    return `  ${file.replace(".svg", "")}: ${JSON.stringify(paths.join(""))},`;
  });
};

writeFileSync(
  new URL("../src/ui/marks-data.ts", import.meta.url),
  `// Made by scripts/marks.mjs from packages/ui/assets. Do not edit.

/** On a 24 by 24 grid. */
export const ICONS = {
${read("icons").join("\n")}
};

/** On a 48 by 48 grid. */
export const STICKERS = {
${read("stickers").join("\n")}
};
`,
);
