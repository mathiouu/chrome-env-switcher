import { useEffect, useState } from 'react';
import { storage } from 'wxt/utils/storage';
import { DEFAULT_CONFIG } from './config';
import type { Config } from './types';

export const configItem = storage.defineItem<Config>('local:config', { fallback: DEFAULT_CONFIG });

/** Current config (null while loading), kept in sync across popup/options. */
export function useConfig() {
  const [config, setConfig] = useState<Config | null>(null);
  useEffect(() => {
    configItem.getValue().then(setConfig);
    return configItem.watch(setConfig);
  }, []);
  const save = (c: Config) => {
    setConfig(c);
    return configItem.setValue(c);
  };
  return [config, save] as const;
}
