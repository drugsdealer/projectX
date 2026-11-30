/**
 * ChunkLoadError — браузер держит страницу от прошлой выкладки и просит файл, которого уже нет.
 * Лечится обычной перезагрузкой: подтянется свежая версия сайта.
 * Перезагружаем один раз за 60 секунд, чтобы не уйти в бесконечный цикл, если дело в сети.
 */
const CHUNK_RE = /ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk|Failed to fetch dynamically imported module|error loading dynamically imported module/i;
const KEY = "stage:chunk-reload-at";

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const e = error as { name?: string; message?: string };
  return e.name === "ChunkLoadError" || CHUNK_RE.test(String(e.message ?? error));
}

/** true — перезагрузка запущена (ошибку показывать и отправлять не нужно). */
export function reloadOnceForChunkError(error: unknown): boolean {
  if (typeof window === "undefined" || !isChunkLoadError(error)) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 60_000) return false; // уже перезагружали — значит, не помогло
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // sessionStorage недоступен — всё равно пробуем один раз
  }
  window.location.reload();
  return true;
}
