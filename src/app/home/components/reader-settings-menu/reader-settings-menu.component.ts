import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { BibleTranslationOption } from '@sr/shared/api';
import { VersesPerPage } from '../../../reader/reader-navigation.util';

/** Compact reader settings menu for display preferences. */
@Component({
  selector: 'sr-reader-settings-menu',
  templateUrl: './reader-settings-menu.component.html',
  styleUrl: './reader-settings-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderSettingsMenu {
  public readonly versesPerPage = input.required<VersesPerPage>();
  public readonly versesPerPageSelected = output<VersesPerPage>();
  public readonly translations = input<BibleTranslationOption[]>([]);
  public readonly selectedTranslationId = input.required<string>();
  public readonly translationsLoading = input(false);
  public readonly translationsError = input<string | null>(null);
  public readonly translationSelected = output<string>();
  public readonly retryTranslations = output<void>();
  public readonly isOpen = signal(false);
  public readonly translationSearch = signal('');
  public readonly verseCounts: VersesPerPage[] = [1, 2, 3];
  private readonly matchingTranslationList = computed(() => {
    const query = this.translationSearch().trim().toLocaleLowerCase();
    const translations = this.translations();
    const selected = translations.find(
      (translation) => translation.id === this.selectedTranslationId(),
    );

    return translations.filter((translation) => {
      if (query) {
        return [
          translation.id,
          translation.name,
          translation.englishName ?? '',
          translation.shortName,
          translation.languageName,
          translation.language,
        ].some((value) => value.toLocaleLowerCase().includes(query));
      }
      return translation.language === selected?.language;
    });
  });
  public readonly visibleTranslations = computed(() =>
    this.matchingTranslationList().slice(0, 40),
  );
  public readonly translationMatchCount = computed(
    () => this.matchingTranslationList().length,
  );
  public readonly selectedTranslation = computed(() =>
    this.translations().find(
      (translation) => translation.id === this.selectedTranslationId(),
    ),
  );

  /** Toggles the settings popover. */
  public toggle(): void {
    this.isOpen.update((open) => !open);
  }

  /**
   * Emits the selected page size and closes the popover.
   * @param {VersesPerPage} count Number of verses per page
   */
  public selectVerseCount(count: VersesPerPage): void {
    this.versesPerPageSelected.emit(count);
    this.isOpen.set(false);
  }

  /**
   * Updates the catalog search query.
   * @param {string} query Search query
   */
  public setTranslationSearch(query: string): void {
    this.translationSearch.set(query);
  }
}
