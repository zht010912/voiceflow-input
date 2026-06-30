import { createContext, useContext, useReducer, type Dispatch, type ReactNode } from 'react';
import type { AppState, AppAction } from '@/types';

export const initialState: AppState = {
  transcript: '',
  sentences: [],
  interimTranscript: '',
  language: 'zh-CN',
  isRecording: false,
  asrMode: 'online',
  isSupported: true,
  error: null,
  statusMessage: null,
  duration: 0,
};

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_TRANSCRIPT':
      return { ...state, transcript: action.payload };
    case 'APPEND_TRANSCRIPT':
      return { ...state, transcript: state.transcript + action.payload };
    case 'ADD_SENTENCE': {
      const sentences = [...state.sentences, action.payload];
      return { ...state, sentences, transcript: state.transcript + action.payload.text };
    }
    case 'DELETE_SENTENCE': {
      const sentences = state.sentences.filter((s) => s.id !== action.payload);
      return { ...state, sentences, transcript: sentences.map((s) => s.text).join('') };
    }
    case 'UPDATE_SENTENCE': {
      const sentences = state.sentences.map((s) =>
        s.id === action.payload.id ? { ...s, text: action.payload.text } : s
      );
      return { ...state, sentences, transcript: sentences.map((s) => s.text).join('') };
    }
    case 'SET_INTERIM_TRANSCRIPT':
      return { ...state, interimTranscript: action.payload };
    case 'SET_LANGUAGE':
      return { ...state, language: action.payload };
    case 'SET_IS_RECORDING':
      return { ...state, isRecording: action.payload };
    case 'SET_IS_SUPPORTED':
      return { ...state, isSupported: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    case 'SET_STATUS_MESSAGE':
      return { ...state, statusMessage: action.payload };
    case 'CLEAR_STATUS_MESSAGE':
      return { ...state, statusMessage: null };
    case 'SET_DURATION':
      return { ...state, duration: action.payload };
    case 'SET_ASR_MODE':
      return { ...state, asrMode: action.payload };
    case 'CLEAR_TRANSCRIPT':
      return { ...state, transcript: '', interimTranscript: '', sentences: [] };
    case 'RESET':
      return initialState;
    default:
      return state;
  }
}

const StateContext = createContext<AppState | null>(null);
const DispatchContext = createContext<Dispatch<AppAction> | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState);

  return (
    <StateContext.Provider value={state}>
      <DispatchContext.Provider value={dispatch}>
        {children}
      </DispatchContext.Provider>
    </StateContext.Provider>
  );
}

export function useAppState(): AppState {
  const ctx = useContext(StateContext);
  if (ctx === null) {
    throw new Error('useAppState must be used within an AppProvider');
  }
  return ctx;
}

export function useAppDispatch(): Dispatch<AppAction> {
  const ctx = useContext(DispatchContext);
  if (ctx === null) {
    throw new Error('useAppDispatch must be used within an AppProvider');
  }
  return ctx;
}
