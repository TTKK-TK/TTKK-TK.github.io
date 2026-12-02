const origin = "https://ttkk-tk.github.io";
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function canonical(value) {
  const url = new URL(value, origin);
  if (
    url.origin !== origin ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw TypeError("Expected a canonical public site path.");
  return url.href;
}

/** Return static Open Graph and Twitter Card markup for one public site page. */
export function renderSocialHead({
  lang,
  title,
  description,
  path,
  image,
  alt,
  width = 1200,
  height = 630,
  type = "article",
  mime = "image/jpeg",
}) {
  if (
    !["zh", "en"].includes(lang) ||
    ![title, description, path, image, alt].every(
      (s) => typeof s === "string" && s.trim(),
    )
  )
    throw TypeError("Missing localised preview metadata.");
  if (
    !["website", "article"].includes(type) ||
    ![width, height].every((x) => Number.isInteger(x) && x > 0) ||
    !["image/png", "image/jpeg", "image/webp"].includes(mime)
  )
    throw TypeError("Invalid preview type or dimensions.");
  const url = canonical(path),
    picture = canonical(image);
  const og = {
    type,
    site_name: "TTKK-TK",
    locale: lang === "en" ? "en_US" : "zh_CN",
    "locale:alternate": lang === "en" ? "zh_CN" : "en_US",
    title,
    description,
    url,
    image: picture,
    "image:secure_url": picture,
    "image:type": mime,
    "image:width": width,
    "image:height": height,
    "image:alt": alt,
  };
  const twitter = {
    card: "summary_large_image",
    title,
    description,
    image: picture,
    "image:alt": alt,
  };
  return [
    ...Object.entries(og).map(
      ([k, v]) => '<meta property="og:' + k + '" content="' + escape(v) + '">',
    ),
    ...Object.entries(twitter).map(
      ([k, v]) => '<meta name="twitter:' + k + '" content="' + escape(v) + '">',
    ),
  ].join("\n");
}
