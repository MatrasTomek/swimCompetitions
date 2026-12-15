/**
 * Name to save an imported start list under. A PDF without a recognisable header gives an empty name, which
 * `POST /competitions` refuses — such a list is called "Lista startowa – <klub>" (the admin can rename it later).
 */
export function listName(nazwa: string | null | undefined, klub: string): string {
  return nazwa?.trim() ? nazwa : `Lista startowa – ${klub.trim()}`;
}
