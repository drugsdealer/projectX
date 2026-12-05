export function normalizeMediaUrl(url?: string | null) {
  return typeof url === "string" ? url.trim() : "";
}

function isSvgUrl(url?: string | null) {
  const src = normalizeMediaUrl(url).toLowerCase();
  return /\.svg(?:[?#]|$)/i.test(src) || src.startsWith("data:image/svg+xml");
}

export function isImageKitUrl(url?: string | null) {
  const src = normalizeMediaUrl(url);
  if (!src) return false;
  const endpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/g, "");
  if (endpoint && src.startsWith(`${endpoint}/`)) return true;
  return /^https:\/\/(?:[^/]+\.)?imagekit\.io\//i.test(src) || /^https:\/\/ik\.imagekit\.io\//i.test(src);
}

// Картинки ImageKit отдаём через свой домен: /ik/<путь>?<параметры>.
// Прямой ik.imagekit.io не проходит у части российских операторов, а наш сервер
// до него достучаться может — nginx проксирует и кэширует запросы.
export const IMAGE_PROXY_PREFIX = "/ik";
// Cloudinary (старые картинки Premium, логотипы брендов) и видео ImageKit — тоже через свой
// домен: rewrites в next.config.mjs. Видео нельзя гнать через /ik — там нет докачки (Range).
const CLOUDINARY_ORIGIN = "https://res.cloudinary.com/dhufbfxcy/";
const CLOUDINARY_PROXY_PREFIX = "/cl";
const VIDEO_PROXY_PREFIX = "/ikv";

// Любую картинку ImageKit или Cloudinary переводит на свой домен; остальное — как есть.
// Повторный вызов на уже проксированном адресе ничего не меняет.
export function toProxiedImageUrl(url?: string | null) {
  const src = normalizeMediaUrl(url);
  if (!src) return src;
  if (src.startsWith(CLOUDINARY_ORIGIN)) return `${CLOUDINARY_PROXY_PREFIX}/${src.slice(CLOUDINARY_ORIGIN.length)}`;
  if (!isImageKitUrl(src)) return src;
  try {
    const parsed = new URL(src);
    return `${IMAGE_PROXY_PREFIX}${parsed.pathname}${parsed.search}`;
  } catch {
    return src;
  }
}

export function toProxiedVideoUrl(url?: string | null) {
  const src = normalizeMediaUrl(url);
  if (!src || !/^https:\/\/ik\.imagekit\.io\/qowmy92ny\//i.test(src)) return src;
  const parsed = new URL(src);
  return `${VIDEO_PROXY_PREFIX}${parsed.pathname}${parsed.search}`;
}

export function shouldBypassNextImageOptimization(url?: string | null) {
  const src = normalizeMediaUrl(url);
  // Проксированные картинки уже сжаты параметрами tr= — оптимизатор Next не нужен.
  if (src.startsWith(`${IMAGE_PROXY_PREFIX}/`) || src.startsWith(`${CLOUDINARY_PROXY_PREFIX}/`)) return true;
  // Локальные файлы из /public отдаём через оптимизатор Next — он рядом, это дёшево.
  if (!/^https?:\/\//i.test(src)) return false;
  if (isSvgUrl(src)) return true;
  // Внешние картинки (в т.ч. ImageKit) отдаём браузеру напрямую.
  // ImageKit уже сам режет размер и качество через параметры tr=w-..,q-..,
  // а прогон через /_next/image заставлял бы наш сервер скачивать каждую картинку
  // и обрабатывать её заново: лишняя нагрузка и точка отказа (ловили 504).
  return true;
}

type ImageKitTransformOptions = {
  width?: number;
  height?: number;
  quality?: number | "auto";
  format?: "auto" | "webp" | "avif" | "jpg" | "png";
  dpr?: number | "auto";
  // crop strategy (напр. "maintain_ratio") и фокус ("auto" — умная обрезка по объекту)
  crop?: string;
  focus?: string;
};

function numberParam(value?: number) {
  if (!Number.isFinite(value)) return null;
  return Math.max(1, Math.round(value as number));
}

export function imageKitTransform(options: ImageKitTransformOptions = {}) {
  const parts: string[] = [];
  const width = numberParam(options.width);
  const height = numberParam(options.height);
  if (width) parts.push(`w-${width}`);
  if (height) parts.push(`h-${height}`);
  if (options.crop) parts.push(`c-${options.crop}`);
  if (options.focus) parts.push(`fo-${options.focus}`);
  parts.push(`q-${options.quality ?? "auto"}`);
  parts.push(`f-${options.format ?? "auto"}`);
  if (options.dpr) parts.push(`dpr-${options.dpr}`);
  return parts.join(",");
}

export function getOptimizedImageUrl(url?: string | null, options: ImageKitTransformOptions = {}) {
  const src = normalizeMediaUrl(url);
  // Старые фото на Cloudinary (часть Premium) — тоже нужной ширины и в WebP/AVIF: 250 КБ → ~40 КБ.
  if (src && options.width && isCloudinaryUrl(src) && !isSvgUrl(src) && src.includes("/image/upload/")) {
    return toProxiedImageUrl(cloudinaryTransform(src, Math.max(1, Math.round(options.width))));
  }
  if (!src || !isImageKitUrl(src) || isSvgUrl(src)) return toProxiedImageUrl(src);

  try {
    const parsed = new URL(src);
    parsed.searchParams.set("tr", imageKitTransform(options));
    return toProxiedImageUrl(parsed.toString());
  } catch {
    return src;
  }
}

function isCloudinaryUrl(url?: string | null) {
  return /^https:\/\/res\.cloudinary\.com\//i.test(normalizeMediaUrl(url));
}

function cloudinaryTransform(url: string, width: number) {
  if (url.includes("/upload/w_")) return url;
  return url.replace("/upload/", `/upload/w_${width},q_auto,f_auto/`);
}

// Универсальная сжатая версия картинки сторис: ImageKit — через getOptimizedImageUrl,
// Cloudinary (старые сторис) — через нативный transform в URL, иначе — как есть.
export function getStoryImageUrl(url?: string | null, width = 480) {
  const src = normalizeMediaUrl(url);
  if (!src) return src;
  if (isImageKitUrl(src)) return getOptimizedImageUrl(src, { width, quality: "auto" });
  if (isCloudinaryUrl(src)) return toProxiedImageUrl(cloudinaryTransform(src, width));
  return src;
}

export function isAllowedMediaUrl(url?: string | null) {
  const src = normalizeMediaUrl(url);
  if (!src) return false;
  if (src.startsWith("/")) return true;
  return isImageKitUrl(src);
}
