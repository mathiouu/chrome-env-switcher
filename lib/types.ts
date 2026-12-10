export type OpenMode = 'same' | 'new' | 'ask';

export interface Environment {
  id: string;
  name: string;
  /** Base URL: origin + optional base path, e.g. https://staging.customer.com/app */
  url: string;
  /** #rrggbb */
  color: string;
}

export interface Platform {
  id: string;
  name: string;
  /** Optional emoji or short text */
  icon?: string;
  envs: Environment[];
}

export interface Settings {
  openMode: OpenMode;
  keepPath: boolean;
  keepQuery: boolean;
  keepHash: boolean;
}

export interface Config {
  platforms: Platform[];
  settings: Settings;
}
