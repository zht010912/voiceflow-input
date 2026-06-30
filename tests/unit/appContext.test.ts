import { describe, it, expect } from 'vitest';
import { appReducer, initialState } from '@/context/AppContext';
import type { AppState, AppAction } from '@/types';

function dispatch(state: AppState, action: AppAction): AppState {
  return appReducer(state, action);
}

describe('appReducer', () => {
  describe('initial state', () => {
    it('should have correct default values', () => {
      expect(initialState.transcript).toBe('');
      expect(initialState.interimTranscript).toBe('');
      expect(initialState.language).toBe('zh-CN');
      expect(initialState.isRecording).toBe(false);
      expect(initialState.isSupported).toBe(true);
      expect(initialState.error).toBeNull();
      expect(initialState.statusMessage).toBeNull();
    });

    it('should contain exactly 10 fields', () => {
      expect(Object.keys(initialState)).toHaveLength(10);
    });

    it('should have asrMode default to online', () => {
      expect(initialState.asrMode).toBe('online');
    });
  });

  describe('SET_TRANSCRIPT', () => {
    it('should replace transcript with new value', () => {
      const state = dispatch(initialState, {
        type: 'SET_TRANSCRIPT',
        payload: 'hello world',
      });
      expect(state.transcript).toBe('hello world');
    });

    it('should overwrite existing transcript', () => {
      const prev = { ...initialState, transcript: 'old text' };
      const state = dispatch(prev, {
        type: 'SET_TRANSCRIPT',
        payload: 'new text',
      });
      expect(state.transcript).toBe('new text');
    });

    it('should not modify other fields', () => {
      const state = dispatch(initialState, {
        type: 'SET_TRANSCRIPT',
        payload: 'text',
      });
      expect(state.language).toBe('zh-CN');
      expect(state.isRecording).toBe(false);
    });
  });

  describe('APPEND_TRANSCRIPT', () => {
    it('should append text to empty transcript', () => {
      const state = dispatch(initialState, {
        type: 'APPEND_TRANSCRIPT',
        payload: 'hello',
      });
      expect(state.transcript).toBe('hello');
    });

    it('should append text to existing transcript', () => {
      const prev = { ...initialState, transcript: 'hello ' };
      const state = dispatch(prev, {
        type: 'APPEND_TRANSCRIPT',
        payload: 'world',
      });
      expect(state.transcript).toBe('hello world');
    });

    it('should append empty string without change', () => {
      const prev = { ...initialState, transcript: 'text' };
      const state = dispatch(prev, {
        type: 'APPEND_TRANSCRIPT',
        payload: '',
      });
      expect(state.transcript).toBe('text');
    });
  });

  describe('SET_INTERIM_TRANSCRIPT', () => {
    it('should set interim transcript', () => {
      const state = dispatch(initialState, {
        type: 'SET_INTERIM_TRANSCRIPT',
        payload: 'partial...',
      });
      expect(state.interimTranscript).toBe('partial...');
    });

    it('should replace previous interim transcript', () => {
      const prev = { ...initialState, interimTranscript: 'old interim' };
      const state = dispatch(prev, {
        type: 'SET_INTERIM_TRANSCRIPT',
        payload: 'new interim',
      });
      expect(state.interimTranscript).toBe('new interim');
    });
  });

  describe('SET_LANGUAGE', () => {
    it.each(['zh-CN', 'en-US', 'mixed'] as const)(
      'should set language to %s',
      (lang) => {
        const state = dispatch(initialState, {
          type: 'SET_LANGUAGE',
          payload: lang,
        });
        expect(state.language).toBe(lang);
      },
    );
  });

  describe('SET_IS_RECORDING', () => {
    it('should set isRecording to true', () => {
      const state = dispatch(initialState, {
        type: 'SET_IS_RECORDING',
        payload: true,
      });
      expect(state.isRecording).toBe(true);
    });

    it('should set isRecording to false', () => {
      const prev = { ...initialState, isRecording: true };
      const state = dispatch(prev, {
        type: 'SET_IS_RECORDING',
        payload: false,
      });
      expect(state.isRecording).toBe(false);
    });
  });

  describe('SET_IS_SUPPORTED', () => {
    it('should set isSupported to false', () => {
      const state = dispatch(initialState, {
        type: 'SET_IS_SUPPORTED',
        payload: false,
      });
      expect(state.isSupported).toBe(false);
    });
  });

  describe('SET_ERROR', () => {
    it('should set error message', () => {
      const state = dispatch(initialState, {
        type: 'SET_ERROR',
        payload: 'something went wrong',
      });
      expect(state.error).toBe('something went wrong');
    });

    it('should clear error when payload is null', () => {
      const prev = { ...initialState, error: 'previous error' };
      const state = dispatch(prev, { type: 'SET_ERROR', payload: null });
      expect(state.error).toBeNull();
    });
  });

  describe('SET_STATUS_MESSAGE', () => {
    it('should set status message', () => {
      const state = dispatch(initialState, {
        type: 'SET_STATUS_MESSAGE',
        payload: '已复制到剪贴板',
      });
      expect(state.statusMessage).toBe('已复制到剪贴板');
    });
  });

  describe('CLEAR_STATUS_MESSAGE', () => {
    it('should clear status message', () => {
      const prev = {
        ...initialState,
        statusMessage: 'some message',
      };
      const state = dispatch(prev, { type: 'CLEAR_STATUS_MESSAGE' });
      expect(state.statusMessage).toBeNull();
    });
  });

  describe('CLEAR_TRANSCRIPT', () => {
    it('should clear both transcript and interimTranscript', () => {
      const prev = {
        ...initialState,
        transcript: 'final text',
        interimTranscript: 'interim text',
      };
      const state = dispatch(prev, { type: 'CLEAR_TRANSCRIPT' });
      expect(state.transcript).toBe('');
      expect(state.interimTranscript).toBe('');
    });

    it('should not modify other fields', () => {
      const prev = {
        ...initialState,
        transcript: 'text',
        language: 'en-US',
        isRecording: true,
      };
      const state = dispatch(prev, { type: 'CLEAR_TRANSCRIPT' });
      expect(state.language).toBe('en-US');
      expect(state.isRecording).toBe(true);
    });
  });

  describe('UPDATE_SENTENCE', () => {
    it('should update text of existing sentence by id', () => {
      const prev = {
        ...initialState,
        sentences: [
          { id: 'a', text: 'hello' },
          { id: 'b', text: 'world' },
        ],
        transcript: 'helloworld',
      };
      const state = dispatch(prev, { type: 'UPDATE_SENTENCE', payload: { id: 'a', text: 'hi' } });
      expect(state.sentences[0].text).toBe('hi');
      expect(state.sentences[1].text).toBe('world');
      expect(state.transcript).toBe('hiworld');
    });

    it('should recompute transcript from updated sentences', () => {
      const prev = {
        ...initialState,
        sentences: [{ id: 'x', text: 'old' }],
        transcript: 'old',
      };
      const state = dispatch(prev, { type: 'UPDATE_SENTENCE', payload: { id: 'x', text: 'new' } });
      expect(state.transcript).toBe('new');
    });

    it('should not modify sentences when id not found', () => {
      const prev = {
        ...initialState,
        sentences: [{ id: 'z', text: 'keep' }],
        transcript: 'keep',
      };
      const state = dispatch(prev, { type: 'UPDATE_SENTENCE', payload: { id: 'missing', text: 'changed' } });
      expect(state.sentences).toEqual(prev.sentences);
      expect(state.transcript).toBe('keep');
    });
  });

  describe('RESET', () => {
    it('should restore initial state from any state', () => {
      const dirty: AppState = {
        transcript: 'lots of text',
        interimTranscript: 'partial',
        language: 'mixed',
        isRecording: true,
        isSupported: false,
        error: 'some error',
        statusMessage: 'hello',
      };
      const state = dispatch(dirty, { type: 'RESET' });
      expect(state).toEqual(initialState);
    });
  });

  describe('unknown action', () => {
    it('should return current state unchanged', () => {
      const prev = { ...initialState, transcript: 'keep me' };
      const state = appReducer(prev, { type: 'UNKNOWN' } as unknown as AppAction);
      expect(state).toBe(prev); // Same reference since no change
    });
  });

  describe('immutability', () => {
    it('should return a new object on mutation', () => {
      const state1 = dispatch(initialState, {
        type: 'SET_TRANSCRIPT',
        payload: 'a',
      });
      expect(state1).not.toBe(initialState);
    });

    it('should not mutate the previous state', () => {
      const prev = { ...initialState, transcript: 'before' };
      const state = dispatch(prev, {
        type: 'SET_TRANSCRIPT',
        payload: 'after',
      });
      expect(prev.transcript).toBe('before');
      expect(state.transcript).toBe('after');
    });
  });
});
