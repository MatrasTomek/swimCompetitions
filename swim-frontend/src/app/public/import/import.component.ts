import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InputText } from 'primeng/inputtext';
import { Button } from 'primeng/button';
import { Message } from 'primeng/message';
import { Card } from 'primeng/card';
import { Toast } from 'primeng/toast';
import { Dialog } from 'primeng/dialog';
import { MessageService } from 'primeng/api';
import { HeaderComponent } from '../../shared/header/header.component';
import { SearchInputComponent } from '../../shared/search-input/search-input.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Competition, LtContest, LtCacheStatus } from '../../core/models';
import { isDrawingClub } from './drawing-club';
import { startlistLinkKind } from './startlist-link';
import { listName } from './list-name';

const FORM_STORAGE_KEY = 'swim_import_form';

/** Import form fields remembered in this browser session. */
interface ImportFormState {
  searchQuery: string;
  contest: LtContest | null;
  manualUrl: string;
  basen?: '25m' | '50m';
  klub: string;
}

@Component({
  selector: 'app-import',
  imports: [FormsModule, RouterLink, InputText, Button, Message, Card, Toast, Dialog, HeaderComponent, SearchInputComponent],
  providers: [MessageService],
  template: `
    <app-header [isAdmin]="true" />
    <div class="swim-page">
      <a routerLink="/" class="back">← Listy startowe</a>
      <h1 class="swim-page-title">Pobierz listę startową</h1>

      <p-card styleClass="import-card">
        <div class="form">

          <!-- 1. livetiming.pl cache -->
          <div class="field">
            <label>Połączenie z livetiming.pl</label>
            <div class="cache-strip">
              <span class="cache-status-label">
                @if (cacheRefreshing()) {
                  <span class="cache-refreshing"><span class="lt-spinner"></span>Trwa łączenie z livetiming.pl…</span>
                } @else if (cacheError()) {
                  <span class="warn">brak połączenia</span>
                } @else if (!cacheStatus()) {
                  <span class="muted">sprawdzanie…</span>
                } @else if (!cacheStatus()!.exists) {
                  <span class="warn">brak listy zawodów</span>
                } @else {
                  <span [class]="cacheStatus()!.is_fresh ? 'ok' : 'warn'">
                    {{ cacheStatus()!.is_fresh ? 'połączono' : 'lista nieaktualna' }}
                  </span>
                  &nbsp;·&nbsp; {{ cacheStatus()!.count ?? 0 }} zawodów
                  @if (cacheStatus()!.age_hours !== undefined) {
                    &nbsp;·&nbsp; {{ cacheStatus()!.age_hours }}h temu
                  }
                }
              </span>
              @if (!cacheRefreshing() && (cacheError() || (cacheStatus() && (!connected() || auth.isLoggedIn())))) {
                <p-button
                  [label]="connected() ? '↺ Odśwież' : 'Połącz'"
                  size="small"
                  severity="secondary"
                  (onClick)="doRefreshCache()"
                  styleClass="cache-btn" />
              }
            </div>
          </div>

          @if (!connected() && (cacheStatus() || cacheError())) {
            <small class="hint">Wyszukiwarka zawodów działa po połączeniu z livetiming.pl — bez niej wklej link do listy startowej (PDF).</small>
          }

          <!-- 2. Competition -->
          @if (connected()) {
          <div class="field">
            <label for="search-input">Zawody — nazwa lub miasto *</label>
            @if (contest(); as c) {
              <div class="result-card selected">
                <div class="result-info">
                  <div class="result-name">{{ c.name }}</div>
                  <div class="result-meta">{{ c.city }}{{ c.city && c.date ? ' · ' : '' }}{{ c.date }}</div>
                </div>
                <button type="button" class="link-btn" (click)="clearContest()">zmień</button>
              </div>
            } @else {
              <app-search-input class="w-full" inputId="search-input" [highlight]="false"
                placeholder="np. Kraków, Mistrzostwa Małopolski…"
                [value]="searchQuery" (valueChange)="searchQuery = $event; onSearchChange()" />

              @if (searchLoading()) {
                <div class="search-hint">Wyszukiwanie…</div>
              }

              @if (searchResults().length > 0) {
                <div class="search-results">
                  @for (r of searchResults(); track r.uuid) {
                    <div class="result-card" (click)="selectContest(r)">
                      <div class="result-info">
                        <div class="result-name">{{ r.name }}</div>
                        <div class="result-meta">{{ r.city }}{{ r.city && r.date ? ' · ' : '' }}{{ r.date }}</div>
                      </div>
                      @if (r.category) {
                        <span class="cat-badge" [style.color]="CAT_COLOR[r.category] || '#888'">
                          {{ CAT_LABEL[r.category] || r.category }}
                        </span>
                      }
                    </div>
                  }
                </div>
              }

              @if (searchQuery.trim().length >= 2 && !searchLoading() && searchResults().length === 0) {
                <div class="search-hint">Nie znaleziono. Spróbuj innej frazy lub połącz się ponownie z livetiming.pl.</div>
              }

            }
          </div>
          }

          @if (!contest()) {
            <!-- 2a. Upload a PDF from the computer — works even when livetiming.pl blocks the server -->
            <div class="field">
              <label for="file-input">Wgraj listę startową (PDF) z dysku *</label>
              @if (pdfFile()) {
                <div class="result-card selected">
                  <div class="result-info"><div class="result-name">{{ pdfFile()!.name }}</div></div>
                  <button type="button" class="link-btn" (click)="clearFile()">zmień</button>
                </div>
              } @else {
                <input id="file-input" type="file" accept="application/pdf,.pdf" class="file-input"
                  (change)="onFileChange($event)" />
                <small class="hint">Pobierz listę startową z livetiming.pl w przeglądarce i wgraj plik tutaj.</small>
              }
            </div>

            @if (!pdfFile()) {
              <!-- 2b. …or a link (contest page or a direct PDF link on livetiming.pl) -->
              <div class="field">
                <label for="link-input">albo wklej link do listy startowej</label>
                <input id="link-input" pInputText [(ngModel)]="manualUrl" (ngModelChange)="saveForm()"
                  placeholder="https://live.livetiming.pl/…/startowa.pdf" class="w-full" />
                <small class="hint">Link do pliku PDF z livetiming.pl albo do strony zawodów (https://livetiming.pl/contest/…).</small>
              </div>
            }

            @if (pdfFile() || linkKind() === 'pdf') {
              <div class="field">
                <span class="field-label" id="basen-label">Basen *</span>
                <div class="pool" role="radiogroup" aria-labelledby="basen-label">
                  @for (b of POOLS; track b) {
                    <label class="pool-opt">
                      <input type="radio" name="basen" [value]="b" [(ngModel)]="basen" (ngModelChange)="saveForm()" />
                      {{ b }}
                    </label>
                  }
                </div>
              </div>
            }
          }

          <!-- 3. Club -->
          <div class="field">
            <label for="klub-input">Klub *</label>
            <input id="klub-input" pInputText [(ngModel)]="klub" (ngModelChange)="saveForm()"
              placeholder="np. Olimpijczyk" class="w-full" />
          </div>

          @if (error()) { <p-message severity="error" [text]="error()!" /> }

          <div class="actions">
            <p-button label="Pobierz listę startową" [loading]="loading()"
              [disabled]="loading()" (onClick)="doImport()" />
          </div>
          <small class="hint">
            Lista zostanie zapisana na serwerze i od razu będzie widoczna dla wszystkich na stronie głównej.
          </small>
        </div>
      </p-card>
    </div>
    <p-toast />

    <p-dialog header="Dodatkowe losowanie" [(visible)]="drawingVisible" [modal]="true" [dismissableMask]="true"
      [style]="{width:'420px'}" [breakpoints]="{'640px':'95vw'}">
      <p class="drawing-text">
        Bulwa Mać, organizator nie przewidział takiej sytuacji, więc zostało wprowadzone dodatkowe losowanie.
        Zadzwonimy do Państwa i poinformujemy o wynikach.
      </p>
      <div class="dialog-actions">
        <p-button label="Zamknij" (onClick)="drawingVisible = false" />
      </div>
    </p-dialog>
  `,
  styles: [`
    .back           { display: inline-block; margin-bottom: 1rem; color: var(--swim-muted); text-decoration: none; font-size: .85rem; }
    .import-card    { max-width: 650px; background: var(--swim-card) !important; }
    .form           { display: flex; flex-direction: column; gap: 1.25rem; }
    .field          { display: flex; flex-direction: column; gap: .4rem; min-width: 0; }
    .field label    { font-size: .85rem; color: var(--swim-muted); }
    .w-full         { width: 100%; }
    .hint           { font-size: .78rem; color: var(--swim-muted); }
    .actions        { display: flex; gap: 1rem; flex-wrap: wrap; }

    /* Cache strip */
    .cache-strip      { display: flex; align-items: center; justify-content: space-between; gap: .75rem; flex-wrap: wrap; background: #0a0a0a; border: 1px solid #1e1e1e; border-radius: 5px; padding: .4rem .75rem; font-size: .78rem; color: #777; }
    .cache-status-label { flex: 1; }
    .ok   { color: #4caf50; }
    .warn { color: #fa8030; }
    .muted { color: #555; }
    :host ::ng-deep .cache-btn .p-button { padding: .2rem .6rem; font-size: .72rem; }
    .cache-refreshing { display: inline-flex; align-items: center; gap: .45rem; color: #f0a800; white-space: nowrap; }
    .lt-spinner       { display: inline-block; width: 12px; height: 12px; border: 2px solid #f0a800; border-top-color: transparent; border-radius: 50%; animation: lt-spin .7s linear infinite; flex-shrink: 0; }
    @keyframes lt-spin { to { transform: rotate(360deg); } }

    /* Search results */
    .search-results { display: flex; flex-direction: column; gap: .35rem; max-height: 320px; overflow-y: auto; }
    .result-card    { background: #161616; border: 1px solid #252525; border-radius: 6px; padding: .55rem .85rem; cursor: pointer; display: flex; align-items: center; gap: .7rem; transition: border-color .12s; }
    .result-card:hover { border-color: #f0a800; }
    .result-card.selected { cursor: default; border-color: #f0a800; }
    .result-info    { flex: 1; min-width: 0; }
    .result-name    { color: #e8e8e8; font-size: .85rem; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    @media (max-width: 640px) {
      .result-name  { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    }
    .result-meta    { color: #555; font-size: .74rem; margin-top: .1rem; }
    .cat-badge      { font-size: .66rem; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; padding: 2px 6px; border-radius: 3px; background: #111; flex-shrink: 0; }
    .search-hint    { color: #555; font-size: .82rem; }
    .link-btn       { background: none; border: none; color: #f0a800; cursor: pointer; padding: 0; font-size: .82rem; text-decoration: underline; }

    .drawing-text   { margin: 0 0 1rem; line-height: 1.5; }
    .dialog-actions { display: flex; justify-content: flex-end; }

    .field-label { font-size: .85rem; color: var(--swim-muted); }
    .pool        { display: flex; gap: 1.25rem; }
    .pool-opt    { display: inline-flex; align-items: center; gap: .4rem; cursor: pointer; color: #e8e8e8; font-size: .9rem; }
    .file-input  { color: #e8e8e8; font-size: .85rem; }
    .file-input::file-selector-button { background: #161616; color: #f0a800; border: 1px solid #f0a800; border-radius: 5px; padding: .4rem .8rem; margin-right: .75rem; cursor: pointer; font-size: .82rem; }
    .file-input::file-selector-button:hover { background: #1e1e1e; }
  `]
})
export class ImportComponent implements OnInit, OnDestroy {
  private api    = inject(ApiService);
  private router = inject(Router);
  private msg    = inject(MessageService);
  readonly auth  = inject(AuthService);

  // ── Form state (persisted in sessionStorage) ─────────────────────────
  searchQuery = '';
  contest     = signal<LtContest | null>(null);
  manualUrl   = '';
  basen: '25m' | '50m' = '25m';
  klub        = '';
  /** Uploaded PDF — not persisted (a File can't go in sessionStorage); takes precedence over the link. */
  pdfFile     = signal<File | null>(null);
  readonly POOLS = ['25m', '50m'] as const;
  /** Re-read from the field on every check — manualUrl is a plain property bound with ngModel. */
  linkKind() { return startlistLinkKind(this.manualUrl); }

  onFileChange(ev: Event) {
    const input = ev.target as HTMLInputElement;
    this.pdfFile.set(input.files?.[0] ?? null);
    this.error.set(null);
  }
  clearFile() { this.pdfFile.set(null); }

  // ── Search state ─────────────────────────────────────────────────────
  searchResults = signal<LtContest[]>([]);
  searchLoading = signal(false);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  cacheStatus     = signal<LtCacheStatus | null>(null);
  cacheRefreshing = signal(false);
  cacheError      = signal(false);
  /** Search and import fields are shown only with an up-to-date contest list from livetiming.pl. */
  connected       = computed(() => !!this.cacheStatus()?.is_fresh);

  readonly CAT_LABEL: Record<string, string> = {
    regional: 'okręgowe', national: 'centralne',
    calendar: 'kalendarz', international: 'międzynarodowe',
  };
  readonly CAT_COLOR: Record<string, string> = {
    regional: '#6ab0ee', national: '#a07eee',
    calendar: '#6dcfa0', international: '#e8a060',
  };

  // ── Import state ─────────────────────────────────────────────────────
  loading = signal(false);
  error   = signal<string | null>(null);
  /** "Additional drawing" notice shown instead of importing for BOSiR (`isDrawingClub()`). */
  drawingVisible = false;

  ngOnInit() {
    this.restoreForm();
    if (!this.contest() && this.searchQuery.trim().length >= 2) this.onSearchChange();
    this.api.getCacheStatus().subscribe({
      next: s => this.cacheStatus.set(s),
      error: () => this.cacheError.set(true),
    });
  }

  ngOnDestroy() {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  // ── Session persistence ──────────────────────────────────────────────
  saveForm() {
    const state: ImportFormState = {
      searchQuery: this.searchQuery,
      contest:     this.contest(),
      manualUrl:   this.manualUrl,
      basen:       this.basen,
      klub:        this.klub,
    };
    try {
      sessionStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage unavailable — the form still works, it just won't be remembered.
    }
  }

  private restoreForm() {
    try {
      const s = JSON.parse(sessionStorage.getItem(FORM_STORAGE_KEY) ?? 'null') as Partial<ImportFormState> | null;
      if (!s) return;
      this.searchQuery = s.searchQuery ?? '';
      this.contest.set(s.contest?.uuid ? s.contest : null);
      this.manualUrl   = s.manualUrl ?? '';
      this.basen       = s.basen === '50m' ? '50m' : '25m';
      this.klub        = s.klub ?? '';
    } catch {
      // Corrupt or unavailable storage — start with an empty form.
    }
  }

  // ── Search ───────────────────────────────────────────────────────────
  onSearchChange() {
    this.saveForm();
    if (this.searchTimer) clearTimeout(this.searchTimer);
    const q = this.searchQuery.trim();
    if (q.length < 2) { this.searchResults.set([]); return; }
    this.searchTimer = setTimeout(() => {
      this.searchLoading.set(true);
      this.api.searchContests(q).subscribe({
        next: res => { this.searchResults.set(res); this.searchLoading.set(false); },
        error: () => { this.searchLoading.set(false); },
      });
    }, 300);
  }

  selectContest(c: LtContest) {
    this.contest.set(c);
    this.searchResults.set([]);
    this.error.set(null);
    this.saveForm();
  }

  clearContest() {
    this.contest.set(null);
    this.saveForm();
    if (this.searchQuery.trim().length >= 2) this.onSearchChange();
  }

  doRefreshCache() {
    this.cacheRefreshing.set(true);
    this.api.refreshContestCache().subscribe({
      next: res => {
        this.cacheStatus.set(res.status);
        this.cacheError.set(false);
        this.cacheRefreshing.set(false);
        if (!res.ok || !res.status.is_fresh) {
          this.msg.add({ severity: 'error', summary: 'Błąd', detail: 'Nie udało się połączyć z livetiming.pl.' });
          return;
        }
        if (!this.contest() && this.searchQuery.trim().length >= 2) this.onSearchChange();
      },
      error: () => {
        this.cacheRefreshing.set(false);
        this.msg.add({ severity: 'error', summary: 'Błąd', detail: 'Nie udało się połączyć z livetiming.pl.' });
      },
    });
  }

  // ── Import ───────────────────────────────────────────────────────────
  private get contestUrl(): string {
    const c = this.contest();
    return c ? `https://livetiming.pl/contest/${c.uuid}` : this.manualUrl.trim();
  }

  doImport() {
    const klub = this.klub.trim();
    const file = this.pdfFile();

    // A pasted link / chosen contest is only required when no file is uploaded.
    const url  = file ? '' : this.contestUrl;
    const kind = file ? null : startlistLinkKind(url);
    if (!file) {
      if (!url)  { this.error.set('Wgraj plik PDF, wklej link do listy startowej lub wybierz zawody z listy.'); return; }
      if (!kind) {
        this.error.set('Wklej link do listy startowej w PDF z livetiming.pl (https://live.livetiming.pl/…/startowa.pdf) albo do strony zawodów (https://livetiming.pl/contest/…).');
        return;
      }
    }
    if (!klub) { this.error.set('Wpisz nazwę klubu.'); return; }
    if (isDrawingClub(klub)) { this.error.set(null); this.drawingVisible = true; return; }

    this.loading.set(true);
    this.error.set(null);
    // A contest page lets a club account fetch results later; an uploaded file or a PDF link does not.
    const contestUrl = kind === 'contest' ? url : undefined;
    const request = file
      ? this.api.previewStartlistFile(file, klub, this.basen)
      : this.api.previewStartlist(url, klub, kind === 'pdf' ? this.basen : undefined);
    request.subscribe({
      next: res => {
        if (!res.ok) { this.fail(res.error ?? 'Błąd parsowania.'); return; }
        const zawody = this.withContestFallbacks(res.zawody);
        this.save({
          ...zawody,
          nazwa: listName(zawody.nazwa, klub),
          ...(contestUrl ? { contest_url: contestUrl } : {}),
        });
      },
      error: err => this.fail(err.error?.error ?? 'Błąd połączenia.'),
    });
  }

  /** Stores the parsed list in `zawody/` (admin only) — from then on everyone sees it on the home page. */
  private save(zawody: Competition) {
    this.api.createCompetition(zawody).subscribe({
      next: res => {
        // Validation errors come back as HTTP 200 with `error` and no `ok`
        if (!res.ok || !res.file) { this.fail(res.error ?? 'Nie udało się zapisać listy.'); return; }
        this.router.navigate(['/zawody', res.file.replace(/\.json$/, ''), 'lista']);
      },
      error: err => this.fail(err.error?.error ?? 'Nie udało się zapisać listy.'),
    });
  }

  /**
   * Names the competition exactly as the contest search showed it, and fills place/date the server
   * couldn't read with what livetiming.pl listed for the chosen contest.
   */
  private withContestFallbacks(zawody: Competition): Competition {
    const c = this.contest();
    if (!c) return zawody;
    return {
      ...zawody,
      nazwa:   c.name         || zawody.nazwa,
      miejsce: zawody.miejsce || c.city,
      data:    zawody.data    || c.date,
    };
  }

  private fail(message: string) {
    this.error.set(message);
    this.loading.set(false);
  }
}
