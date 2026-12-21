import { useEffect, useState } from 'react';
import { storage, type WxtStorageItem } from 'wxt/utils/storage';
import { DEFAULT_AWS, type AwsConfig } from './aws';
import { DEFAULT_CONFIG } from './config';
import type { Config } from './types';

export const configItem = storage.defineItem<Config>('local:config', { fallback: DEFAULT_CONFIG });
/** AWS roles config, apart from Config: its own format (INI) and its own section in the options page. */
export const awsItem = storage.defineItem<AwsConfig>('local:aws', { fallback: DEFAULT_AWS });

/** Ids of the platforms last switched to, most recent first. Kept out of Config so it isn't exported. */
const recentItem = storage.defineItem<string[]>('local:recent', { fallback: [] });
export const getRecent = () => recentItem.getValue();
export const addRecent = async (id: string) => recentItem.setValue([id, ...(await getRecent()).filter((x) => x !== id)].slice(0, 3));

/** Current value (null while loading), kept in sync across popup/options, and its setter. */
function useItem<T>(item: WxtStorageItem<T, {}>) {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    item.getValue().then(setValue);
    return item.watch(setValue);
  }, [item]);
  const save = (v: T) => {
    setValue(v);
    return item.setValue(v);
  };
  return [value, save] as const;
}

export const useConfig = () => useItem(configItem);
export const useAws = () => useItem(awsItem);
