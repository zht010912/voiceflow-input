/**
 * Mock SpeechRecognition for Playwright E2E tests.
 *
 * Replaces window.SpeechRecognition with a controllable mock that
 * simulates speech events without a real microphone.
 *
 * All helper functions are inlined inside installMockSpeechRecognition
 * so that .toString() serialization works correctly in addInitScript.
 */

declare global {
  interface Window {
    __mockSpeech: {
      __simulateInterim: (transcript: string) => void;
      __simulateFinal: (transcript: string) => void;
      __simulateError: (errorType: string) => void;
      __simulateEnd: () => void;
      __reset: () => void;
      __getResults: () => Array<{ isFinal: boolean; transcript: string }>;
      __isStarted: () => boolean;
    };
  }
}

export function installMockSpeechRecognition(): void {
  // ---- All helpers are defined INSIDE so .toString() captures them ----

  function createResultItem(transcript: string, confidence: number) {
    return { transcript, confidence };
  }

  function createResult(transcript: string, isFinal: boolean): SpeechRecognitionResult {
    return {
      isFinal,
      length: 1,
      0: createResultItem(transcript, 0.9),
      item(_index: number): SpeechRecognitionAlternative {
        return createResultItem(transcript, 0.9) as SpeechRecognitionAlternative;
      },
      [Symbol.iterator](): IterableIterator<SpeechRecognitionAlternative> {
        let i = 0;
        return {
          next: (): IteratorResult<SpeechRecognitionAlternative> => {
            if (i < 1) {
              i++;
              return { value: createResultItem(transcript, 0.9) as unknown as SpeechRecognitionAlternative, done: false };
            }
            return { value: undefined as unknown as SpeechRecognitionAlternative, done: true };
          },
          [Symbol.iterator]() { return this; },
        };
      },
    } as SpeechRecognitionResult;
  }

  function createResultList(
    results: Array<{ isFinal: boolean; transcript: string }>,
  ): SpeechRecognitionResultList {
    const mapped = results.map((r) => createResult(r.transcript, r.isFinal));
    const list: Record<string, unknown> = {
      length: mapped.length,
      item(index: number): SpeechRecognitionResult {
        return mapped[index];
      },
      [Symbol.iterator](): IterableIterator<SpeechRecognitionResult> {
        let i = 0;
        return {
          next: (): IteratorResult<SpeechRecognitionResult> => {
            if (i < mapped.length) {
              return { value: mapped[i++], done: false };
            }
            return { value: undefined as unknown as SpeechRecognitionResult, done: true };
          },
          [Symbol.iterator]() { return this; },
        };
      },
    };
    for (let i = 0; i < mapped.length; i++) {
      list[String(i)] = mapped[i];
    }
    return list as unknown as SpeechRecognitionResultList;
  }

  function createRecognitionEvent(
    results: SpeechRecognitionResultList,
    resultIndex: number,
  ): SpeechRecognitionEvent {
    return {
      type: 'result',
      resultIndex,
      results,
      interpretation: null,
      emma: null,
    } as unknown as SpeechRecognitionEvent;
  }

  function createErrorEvent(errorType: string): SpeechRecognitionErrorEvent {
    return {
      type: 'error',
      error: errorType,
      message: `Mock error: ${errorType}`,
    } as SpeechRecognitionErrorEvent;
  }

  // ---- Mock instance ----

  type ResultHandler = ((event: SpeechRecognitionEvent) => void) | null;
  type ErrHandler = ((event: SpeechRecognitionErrorEvent) => void) | null;
  type EndHandler = (() => void) | null;

  interface SpeechSnapshot {
    isFinal: boolean;
    transcript: string;
  }

  const snapshots: SpeechSnapshot[] = [];
  let started = false;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const instance: any = {
    continuous: false,
    interimResults: false,
    lang: '',
    onresult: null as ResultHandler,
    onerror: null as ErrHandler,
    onend: null as EndHandler,

    start() {
      started = true;
      snapshots.length = 0;
    },

    stop() {
      started = false;
      // Trigger onend so hooks properly reset state
      if (instance.onend) {
        instance.onend();
      }
    },

    abort() {
      started = false;
      snapshots.length = 0;
      if (instance.onend) {
        instance.onend();
      }
    },
  };

  class MockSpeechRecognition {
    get continuous() { return instance.continuous; }
    set continuous(v: boolean) { instance.continuous = v; }
    get interimResults() { return instance.interimResults; }
    set interimResults(v: boolean) { instance.interimResults = v; }
    get lang() { return instance.lang; }
    set lang(v: string) { instance.lang = v; }
    get onresult() { return instance.onresult; }
    set onresult(v: ResultHandler) { instance.onresult = v; }
    get onerror() { return instance.onerror; }
    set onerror(v: ErrHandler) { instance.onerror = v; }
    get onend() { return instance.onend; }
    set onend(v: EndHandler) { instance.onend = v; }

    start() { instance.start(); }
    stop() { instance.stop(); }
    abort() { instance.abort(); }
  }

  window.SpeechRecognition = MockSpeechRecognition as unknown as new () => SpeechRecognition;
  window.webkitSpeechRecognition = MockSpeechRecognition as unknown as new () => SpeechRecognition;

  window.__mockSpeech = {
    __simulateInterim(transcript: string) {
      snapshots.push({ isFinal: false, transcript });
      const resultIndex = snapshots.length - 1;
      const list = createResultList(snapshots);
      const event = createRecognitionEvent(list, resultIndex);
      instance.onresult?.(event);
    },

    __simulateFinal(transcript: string) {
      snapshots.push({ isFinal: true, transcript });
      const resultIndex = snapshots.length - 1;
      const list = createResultList(snapshots);
      const event = createRecognitionEvent(list, resultIndex);
      instance.onresult?.(event);
    },

    __simulateError(errorType: string) {
      instance.onerror?.(createErrorEvent(errorType));
    },

    __simulateEnd() {
      instance.onend?.();
    },

    __reset() {
      snapshots.length = 0;
      instance.onresult = null;
      instance.onerror = null;
      instance.onend = null;
    },

    __getResults() {
      return snapshots.map((s) => ({ ...s }));
    },

    __isStarted() {
      return started;
    },
  };
}
