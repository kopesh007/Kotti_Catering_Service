import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveImageToDataUrl } from '../src/services/orderExportService';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('order export images', () => {
  it.each(['response headers', 'response body'])('recovers when the image %s time out', async (phase) => {
    const imageRef = './images/sample-dish.jpg';
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
    const waitForAbort = (signal: AbortSignal) => new Promise<never>((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
    const readBody = vi.fn(waitForAbort);
    const fetchImage = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      const signal = init?.signal;
      if (!signal) throw new Error('Missing export image deadline');
      if (phase === 'response headers') return waitForAbort(signal);
      const response = new Response();
      vi.spyOn(response, 'blob').mockImplementation(() => readBody(signal));
      return response;
    });

    const result = resolveImageToDataUrl(imageRef);
    expect(timeout).toHaveBeenCalledWith(10_000);
    expect(fetchImage).toHaveBeenCalledWith(new URL(imageRef, window.location.href).href, {
      signal: deadline.signal,
    });
    await Promise.resolve();
    expect(readBody).toHaveBeenCalledTimes(phase === 'response body' ? 1 : 0);
    deadline.abort(new DOMException('Image fetch timed out', 'TimeoutError'));

    await expect(result).resolves.toBe(imageRef);
  });
});
