import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from '@jest/globals';
import { ReaderPreferencesService } from './reader-preferences.service';

describe('ReaderPreferencesService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
  });

  it('defaults to one verse', () => {
    expect(TestBed.inject(ReaderPreferencesService).versesPerPage()).toBe(1);
  });

  it('restores a saved page size', () => {
    localStorage.setItem('sr:reader-preferences', JSON.stringify({ versesPerPage: 3 }));

    expect(TestBed.inject(ReaderPreferencesService).versesPerPage()).toBe(3);
  });

  it('ignores unsupported stored page sizes', () => {
    localStorage.setItem('sr:reader-preferences', JSON.stringify({ versesPerPage: 5 }));

    expect(TestBed.inject(ReaderPreferencesService).versesPerPage()).toBe(1);
  });
});
