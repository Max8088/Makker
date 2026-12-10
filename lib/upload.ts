import { File, UploadType } from 'expo-file-system';
import { supabase, SUPABASE_URL } from './supabase';

/**
 * Envoie un fichier du téléphone (photo, vidéo) vers Supabase Storage et renvoie son adresse publique.
 *
 * L'envoi passe par expo-file-system et non par fetch : depuis Expo 56, fetch refuse les fichiers
 * `{ uri, name, type }` dans un FormData. Cette méthode lit le fichier directement depuis le disque,
 * sans le charger en mémoire (utile pour les vidéos).
 */
export async function envoyerFichier(
  bucket: string,
  chemin: string,
  uri: string,
  mimeType: string
): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('No access token');

  const reponse = await new File(uri).upload(
    `${SUPABASE_URL}/storage/v1/object/${bucket}/${chemin}`,
    {
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType,
      sessionType: 'foreground',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'x-upsert': 'true',
      },
    }
  );

  if (reponse.status < 200 || reponse.status >= 300) {
    throw new Error(`Upload failed (${reponse.status}): ${reponse.body}`);
  }

  return supabase.storage.from(bucket).getPublicUrl(chemin).data.publicUrl;
}
