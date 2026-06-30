/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LLM_OPENAI_KEY?: string;
  readonly VITE_LLM_DEEPSEEK_KEY?: string;
  readonly VITE_LLM_SILICONFLOW_KEY?: string;
  readonly VITE_LLM_MOONSHOT_KEY?: string;
  readonly VITE_LLM_ZHIPU_KEY?: string;
  readonly VITE_VOLCANO_ASR_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
