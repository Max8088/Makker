-- Espace de stockage des photos d'ambiance de l'app (affiches et vignettes des sorties).
--
-- Public en lecture : les photos sont libres de droits et ne contiennent aucune donnée de membre.
-- Aucune règle d'écriture : depuis l'app, personne ne peut y ajouter ni y modifier un fichier.
-- Les photos se déposent à la main, dans Supabase (Storage > banque-photos).
--
-- Réversible : delete from storage.buckets where id = 'banque-photos';  (une fois l'espace vidé)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('banque-photos', 'banque-photos', true, 1048576, array['image/jpeg'])
on conflict (id) do nothing;
