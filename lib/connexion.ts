import { supabase } from './supabase';

/** Longueur minimale d'un mot de passe. */
export const MDP_MIN = 8;

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou mot de passe incorrect.',
  email_not_confirmed: 'Ton adresse n’est pas encore confirmée. Ouvre l’e-mail que nous t’avons envoyé.',
  email_address_invalid: 'Cette adresse e-mail n’est pas valable.',
  validation_failed: 'Cette adresse e-mail n’est pas valable.',
  email_address_not_authorized: 'Impossible d’envoyer un e-mail à cette adresse pour l’instant.',
  user_already_exists: 'Un compte existe déjà avec cette adresse. Connecte-toi, ou demande un nouveau mot de passe.',
  email_exists: 'Un compte existe déjà avec cette adresse. Connecte-toi, ou demande un nouveau mot de passe.',
  weak_password: `Ce mot de passe est trop simple. Choisis-en un d’au moins ${MDP_MIN} caractères.`,
  same_password: 'C’est déjà ton mot de passe actuel. Choisis-en un autre.',
  otp_expired: 'Ce code est faux ou n’est plus valable. Vérifie-le, ou demandes-en un nouveau.',
  over_email_send_rate_limit: 'Trop d’e-mails demandés. Attends quelques minutes, puis réessaie.',
  over_request_rate_limit: 'Trop d’essais. Attends quelques minutes, puis réessaie.',
  user_banned: 'Ce compte a été suspendu. Écris-nous à makker.app@gmail.com.',
  signup_disabled: 'Les inscriptions sont fermées pour l’instant.',
};

/** Ce qu'on dit à la personne quand la connexion échoue. Supabase ne parle qu'anglais. */
export function messageErreur(e: unknown): string {
  const { code, name, message = '' } = (e ?? {}) as { code?: string; name?: string; message?: string };
  if (code && MESSAGES[code]) return MESSAGES[code];
  if (name === 'AuthRetryableFetchError' || /network|fetch|délai/i.test(message)) return 'Vérifie ta connexion, puis réessaie.';
  // Les anciennes réponses de Supabase n'ont pas de code.
  if (/invalid login credentials/i.test(message)) return MESSAGES.invalid_credentials;
  if (/not confirmed/i.test(message)) return MESSAGES.email_not_confirmed;
  if (/password should be/i.test(message)) return MESSAGES.weak_password;
  if (/rate limit|only request this after/i.test(message)) return MESSAGES.over_request_rate_limit;
  return 'Quelque chose n’a pas marché. Réessaie dans un instant.';
}

/** Vrai si l'erreur vient d'une adresse pas encore confirmée. */
export const pasConfirme = (e: unknown) => messageErreur(e) === MESSAGES.email_not_confirmed;

/** Envoie par e-mail un code pour choisir un nouveau mot de passe. */
export async function demanderCode(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
  if (error) throw error;
}

/** Vérifie le code reçu par e-mail, puis enregistre le nouveau mot de passe. La personne est alors connectée. */
export async function changerMotDePasse(email: string, code: string, motDePasse: string) {
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
  if (error) throw error;
  const { error: e2 } = await supabase.auth.updateUser({ password: motDePasse });
  // Même mot de passe qu'avant : ce n'est pas un échec, la personne voulait pouvoir se connecter.
  if (e2 && e2.code !== 'same_password') throw e2;
}

/** Renvoie l'e-mail de confirmation après une inscription. */
export async function renvoyerConfirmation(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
  if (error) throw error;
}

/** Vrai si cette inscription vise une adresse déjà prise : Supabase répond alors un faux compte, sans identité. */
export const compteExistant = (user: { identities?: unknown[] } | null) => !!user && user.identities?.length === 0;
