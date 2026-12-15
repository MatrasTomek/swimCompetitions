import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  Competition, AthletesResponse, ResultFetchResponse,
  StartlistPreviewResponse, LiveConfig, LtContest, LtCacheStatus, AthleteProfile,
  Account, AccountSummary, AccountStatus, AuthToken, ClubMember, ClubMemberInput, MemberResult, ResultsFetchResponse,
  RegisterRequest, UserInvoice
} from '../models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiUrl;

  // ── Competitions ────────────────────────────────────────────────────
  getCompetitions() {
    return this.http.get<Competition[]>(`${this.base}/competitions`);
  }

  getCompetition(slug: string) {
    return this.http.get<Competition>(`${this.base}/competitions/${slug}`);
  }

  createCompetition(data: Partial<Competition>) {
    return this.http.post<{ ok?: boolean; file?: string; id?: string; error?: string }>(`${this.base}/competitions`, data);
  }

  uploadCompetitionFile(formData: FormData) {
    return this.http.post<{ ok: boolean; file: string }>(`${this.base}/competitions`, formData);
  }

  updateCompetition(slug: string, data: Partial<Competition>) {
    return this.http.put<{ ok: boolean }>(`${this.base}/competitions/${slug}`, data);
  }

  deleteCompetition(slug: string) {
    return this.http.delete<{ ok: boolean }>(`${this.base}/competitions/${slug}`);
  }

  getCompetitionPdfUrl(slug: string): string {
    return `${this.base}/competitions/${slug}/pdf`;
  }

  // ── Athletes ────────────────────────────────────────────────────────
  getAthletes(q = '', page = 1, perPage = 50) {
    const params = new HttpParams()
      .set('q', q)
      .set('page', page)
      .set('per_page', perPage);
    return this.http.get<AthletesResponse>(`${this.base}/athletes`, { params });
  }

  getAthlete(slug: string) {
    return this.http.get<AthleteProfile>(`${this.base}/athletes/${slug}`);
  }

  getAthletesExportUrl(): string {
    return `${this.base}/athletes/export`;
  }

  /** Direct download link for one athlete's JSON profile (file includes .json). */
  getAthleteFileUrl(file: string): string {
    return `${this.base}/athletes/${file.replace(/\.json$/, '')}`;
  }

  // ── Start list import ───────────────────────────────────────────────
  /**
   * `contestUrl` is a livetiming.pl contest page (pool length read server-side from it) or a direct
   * start list PDF link — then `basen` says the pool length, which the PDF doesn't.
   */
  previewStartlist(contestUrl: string, klub: string, basen?: '25m' | '50m') {
    return this.http.post<StartlistPreviewResponse>(`${this.base}/startlist/preview`, {
      contest_url: contestUrl, klub, ...(basen ? { basen } : {})
    });
  }

  /** Upload a start list PDF from the visitor's computer (no server-side download — works when livetiming.pl blocks the host). */
  previewStartlistFile(file: File, klub: string, basen: '25m' | '50m') {
    const form = new FormData();
    form.append('file', file);
    form.append('klub', klub);
    form.append('basen', basen);
    return this.http.post<StartlistPreviewResponse>(`${this.base}/startlist/preview`, form);
  }

  // ── Results ─────────────────────────────────────────────────────────
  fetchResults(contestUrl: string, jsonFile: string) {
    return this.http.post<ResultFetchResponse>(`${this.base}/results/fetch`, {
      contest_url: contestUrl, json_file: jsonFile
    });
  }

  // ── Live config ─────────────────────────────────────────────────────
  getLiveConfig() {
    return this.http.get<LiveConfig>(`${this.base}/live`);
  }

  saveLiveConfig(config: Partial<LiveConfig>) {
    return this.http.put<{ ok: boolean }>(`${this.base}/live`, config);
  }

  // ── Announcements ───────────────────────────────────────────────────
  deleteAnnouncement(id: string) {
    return this.http.delete<{ ok: boolean }>(`${this.base}/announcements/${id}`);
  }

  // ── Contest cache (livetiming.pl) ────────────────────────────────────
  searchContests(q: string) {
    return this.http.get<LtContest[]>(`${this.base}/contests/search`, { params: { q } });
  }

  getCacheStatus() {
    return this.http.get<LtCacheStatus>(`${this.base}/contests/cache-status`);
  }

  refreshContestCache() {
    return this.http.post<{ ok: boolean; status: LtCacheStatus }>(`${this.base}/contests/cache-refresh`, {});
  }

  // ── Club user accounts ──────────────────────────────────────────────
  register(data: RegisterRequest) {
    return this.http.post<{ ok: boolean }>(`${this.base}/account/register`, data);
  }

  verifyEmail(token: string) {
    return this.http.post<{ ok: boolean }>(`${this.base}/account/verify-email`, { token });
  }

  forgotPassword(email: string) {
    return this.http.post<{ ok: boolean }>(`${this.base}/account/forgot-password`, { email });
  }

  resetPassword(token: string, password: string) {
    return this.http.post<{ ok: boolean }>(`${this.base}/account/reset-password`, { token, password });
  }

  getAccount() {
    return this.http.get<Account>(`${this.base}/account/me`);
  }

  updateAccount(data: { userClub?: string; userInvoice?: UserInvoice }) {
    return this.http.patch<Account>(`${this.base}/account/me`, data);
  }

  deleteAccount(password: string) {
    return this.http.delete<{ ok: boolean }>(`${this.base}/account/me`, { body: { password } });
  }

  /** Returns a fresh token — other sessions of the account are logged out. */
  changePassword(currentPassword: string, newPassword: string) {
    return this.http.post<AuthToken>(`${this.base}/account/change-password`, { currentPassword, newPassword });
  }

  addMember(data: ClubMemberInput) {
    return this.http.post<ClubMember>(`${this.base}/account/members`, data);
  }

  updateMember(memberId: string, data: Partial<ClubMemberInput>) {
    return this.http.patch<{ ok: boolean }>(`${this.base}/account/members/${memberId}`, data);
  }

  deleteMember(memberId: string) {
    return this.http.delete<{ ok: boolean }>(`${this.base}/account/members/${memberId}`);
  }

  /** Downloads the contest's LENEX and stores the results of the account's club members. */
  fetchAccountResults(contestUrl: string) {
    return this.http.post<ResultsFetchResponse>(`${this.base}/account/results/fetch`, { contest_url: contestUrl });
  }

  /** Results of one season (calendar year), optionally of one club member. */
  getAccountResults(year: number, memberId?: string) {
    let params = new HttpParams().set('year', year);
    if (memberId) params = params.set('memberId', memberId);
    return this.http.get<MemberResult[]>(`${this.base}/account/results`, { params });
  }

  // ── Club user accounts — admin ──────────────────────────────────────
  getUsers() {
    return this.http.get<AccountSummary[]>(`${this.base}/users`);
  }

  setUserStatus(userId: string, status: AccountStatus) {
    return this.http.patch<AccountSummary>(`${this.base}/users/${userId}`, { status });
  }
}
