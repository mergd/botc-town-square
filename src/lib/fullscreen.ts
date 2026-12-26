type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozFullScreenElement?: Element | null;
  mozFullScreenEnabled?: boolean;
  mozCancelFullScreen?: () => Promise<void> | void;
  msFullscreenElement?: Element | null;
  msFullscreenEnabled?: boolean;
  msExitFullscreen?: () => Promise<void> | void;
};

type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

export const FULLSCREEN_CHANGE_EVENTS = [
  "fullscreenchange",
  "webkitfullscreenchange",
  "mozfullscreenchange",
  "MSFullscreenChange",
] as const;

function fsDocument(): FsDocument | null {
  return typeof document === "undefined" ? null : (document as FsDocument);
}

export function getFullscreenElement(): Element | null {
  const doc = fsDocument();
  if (!doc) return null;
  return (
    doc.fullscreenElement ??
    doc.webkitFullscreenElement ??
    doc.mozFullScreenElement ??
    doc.msFullscreenElement ??
    null
  );
}

export function isBrowserFullscreen(): boolean {
  return Boolean(getFullscreenElement());
}

export function isFullscreenSupported(): boolean {
  const doc = fsDocument();
  if (!doc) return false;
  if (doc.fullscreenEnabled || doc.webkitFullscreenEnabled || doc.mozFullScreenEnabled || doc.msFullscreenEnabled) {
    return true;
  }
  const el = doc.documentElement as FsElement;
  return Boolean(
    el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen,
  );
}

export async function requestAppFullscreen(target: HTMLElement = document.documentElement): Promise<boolean> {
  if (isBrowserFullscreen()) return true;
  const el = target as FsElement;
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen();
      return true;
    }
    if (el.webkitRequestFullscreen) {
      await Promise.resolve(el.webkitRequestFullscreen());
      return true;
    }
    if (el.mozRequestFullScreen) {
      await Promise.resolve(el.mozRequestFullScreen());
      return true;
    }
    if (el.msRequestFullscreen) {
      await Promise.resolve(el.msRequestFullscreen());
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function exitAppFullscreen(): Promise<void> {
  const doc = fsDocument();
  if (!doc || !isBrowserFullscreen()) return;
  try {
    if (doc.exitFullscreen) {
      await doc.exitFullscreen();
      return;
    }
    if (doc.webkitExitFullscreen) {
      await Promise.resolve(doc.webkitExitFullscreen());
      return;
    }
    if (doc.mozCancelFullScreen) {
      await Promise.resolve(doc.mozCancelFullScreen());
      return;
    }
    if (doc.msExitFullscreen) {
      await Promise.resolve(doc.msExitFullscreen());
    }
  } catch {
    // Fullscreen exit can fail if the document is already leaving fullscreen.
  }
}

export function subscribeFullscreenChange(onChange: () => void): () => void {
  const doc = fsDocument();
  if (!doc) return () => undefined;
  for (const event of FULLSCREEN_CHANGE_EVENTS) {
    doc.addEventListener(event, onChange);
  }
  return () => {
    for (const event of FULLSCREEN_CHANGE_EVENTS) {
      doc.removeEventListener(event, onChange);
    }
  };
}
