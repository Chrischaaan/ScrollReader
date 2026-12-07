import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { BibleTranslationOption } from '@sr/shared/api';
import { APP_ENVIRONMENT } from '../../../../environments/environment';
import { VersesPerPage } from '../../../reader/reader-navigation.util';

/** Compact reader settings menu for display preferences. */
@Component({
  selector: 'sr-reader-settings-menu',
  templateUrl: './reader-settings-menu.component.html',
  styleUrl: './reader-settings-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReaderSettingsMenu {
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly environment = inject(APP_ENVIRONMENT);

  public readonly appVersion = this.environment.appVersion;
  public readonly versesPerPage = input.required<VersesPerPage>();
  public readonly versesPerPageSelected = output<VersesPerPage>();
  public readonly translations = input<BibleTranslationOption[]>([]);
  public readonly selectedTranslationId = input.required<string>();
  public readonly translationsLoading = input(false);
  public readonly translationsError = input<string | null>(null);
  public readonly translationsRequested = output<void>();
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
  public readonly visibleTranslations = computed(() => this.matchingTranslationList().slice(0, 40));
  public readonly translationMatchCount = computed(() => this.matchingTranslationList().length);
  public readonly selectedTranslation = computed(() =>
    this.translations().find((translation) => translation.id === this.selectedTranslationId()),
  );

  /** Toggles the settings popover. */
  public toggle(): void {
    const opening = !this.isOpen();
    this.isOpen.set(opening);
    if (opening) {
      this.translationsRequested.emit();
    }
  }

  /**
   * Closes the popover when a click lands outside the settings menu.
   * @param {MouseEvent} event Document click event
   */
  @HostListener('document:click', ['$event'])
  public closeWhenClickingOutside(event: MouseEvent): void {
    if (event.target instanceof Node && !this.elementRef.nativeElement.contains(event.target)) {
      this.isOpen.set(false);
    }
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
   * Emits the selected translation and closes the popover.
   * @param {string} translationId Selected translation identifier
   */
  public selectTranslation(translationId: string): void {
    this.translationSelected.emit(translationId);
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
