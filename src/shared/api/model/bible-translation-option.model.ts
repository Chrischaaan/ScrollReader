/** Identifies the provider used to load a reader translation. */
export type BibleTranslationProvider = 'helloao' | 'bolls';

/** Bible translation option normalized across providers. */
export interface BibleTranslationOption {
  id: string;
  provider: BibleTranslationProvider;
  providerId: string;
  name: string;
  englishName?: string;
  shortName: string;
  language: string;
  languageName: string;
}
