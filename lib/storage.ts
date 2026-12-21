import { useEffect, useState } from 'react';
import { storage } from 'wxt/utils/storage';
import { DEFAULT_CONFIG } from './config';
import type { Config } from './types';

export const configItem = storage.defineItem<Config>('local:config', { fallback: DEFAULT_CONFIG });

/** Ids of the platforms last switched to, most recent first. Kept out of Config so it isn't exported. */
const recentItem = storage.defineItem<string[]>('local:recent', { fallback: [] });
export const getRecent = () => recentItem.getValue();
export const addRecent = async (id: string) => recentItem.setValue([id, ...(await getRecent()).filter((x) => x !== id)].slice(0, 3));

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
