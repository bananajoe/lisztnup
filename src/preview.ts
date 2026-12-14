export function resolvePreview(id: number, signal: AbortSignal): Promise<string | null> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }

    const callback = `deezer_${Array.from(crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16).padStart(8, '0')).join('')}`;
    const script = document.createElement('script');
    const abort = () => fail(signal.reason);
    const timer = window.setTimeout(() => fail(new Error('Deezer lookup timed out')), 5000);
    function cleanup() {
      window.clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      Reflect.deleteProperty(window, callback);
      script.remove();
    }
    function fail(error: unknown) {
      cleanup();
      reject(error);
    }
    Reflect.set(window, callback, (response: { preview?: unknown } | null) => {
      cleanup();
      const value = response?.preview;
      if (typeof value === 'string') {
        try {
          const url = new URL(value);
          if (url.protocol === 'https:' && url.hostname.endsWith('.dzcdn.net') &&
              !url.username && !url.password && !url.port) {
            resolve(url.href);
            return;
          }
        } catch (error) {
          if (!(error instanceof TypeError)) {
            reject(error);
            return;
          }
        }
      }
      resolve(null);
    });
    script.onerror = () => fail(new Error('Cannot reach Deezer'));
    script.src = `https://api.deezer.com/track/${id}?output=jsonp&callback=${callback}`;
    signal.addEventListener('abort', abort, { once: true });
    document.head.append(script);
  });
}
