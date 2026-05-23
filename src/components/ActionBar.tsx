import { useCallback } from 'react';
import { useAppState, useAppDispatch } from '@/context/AppContext';

export default function ActionBar() {
  const { transcript } = useAppState();
  const dispatch = useAppDispatch();
  const isEmpty = transcript.length === 0;

  const handleClear = useCallback(() => {
    if (isEmpty) return;
    dispatch({ type: 'CLEAR_TRANSCRIPT' });
    dispatch({ type: 'SET_STATUS_MESSAGE', payload: '已清空' });
  }, [isEmpty, dispatch]);

  const handleCopy = useCallback(async () => {
    if (isEmpty) return;
    try {
      await navigator.clipboard.writeText(transcript);
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: '已复制到剪贴板' });
    } catch {
      dispatch({ type: 'SET_STATUS_MESSAGE', payload: '复制失败，请手动复制' });
    }
  }, [isEmpty, transcript, dispatch]);

  return (
    <div className="action-bar">
      <button
        className="btn btn-secondary"
        onClick={handleClear}
        disabled={isEmpty}
        type="button"
      >
        清空
      </button>
      <button
        className="btn btn-primary"
        onClick={handleCopy}
        disabled={isEmpty}
        type="button"
      >
        复制
      </button>
    </div>
  );
}
