import { readFileSync } from "node:fs";
import { renderSocialHead } from "./meta.mjs";

export const sections = JSON.parse(
  readFileSync(new URL("./sections.json", import.meta.url), "utf8"),
);

/** Render the static head for a language-neutral canonical section path. */
export function socialHeadFor(path, lang) {
  const entry = Object.entries(sections).find(
    ([, value]) => value.path === path,
  );
  if (!entry || !["zh", "en"].includes(lang))
    throw Error("Unknown section or language.");
  const [key, section] = entry;
  const [title, , description, alt] = section[lang];
  return renderSocialHead({
    lang,
    title: title + " · TTKK-TK",
    description,
    alt,
    type: section.type || "website",
    path: section.path + (lang === "en" ? "en/" : ""),
    image: "/social/cards/" + key + "-" + lang + ".jpg",
  });
}
