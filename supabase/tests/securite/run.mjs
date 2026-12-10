// Banc de test des règles de sécurité (RLS) de Makker.
// Rejoue les migrations sur un Postgres local (PGlite), sans toucher à la
// production, puis vérifie ce que chaque type d'utilisateur peut faire.
//
// Lancer depuis ce dossier :  npm install  puis  npm test
// (VERBOSE=1 npm test pour voir chaque vérification)
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const MIG = process.argv[2] ?? join(here, '..', '..', 'migrations');
const read = (p) => readFileSync(p, 'utf8');

let db = new PGlite();
const U = {
  A: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', // créateur de S1, partenaire de B
  B: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', // participant de S1
  C: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', // inconnu (créateur de S2)
  D: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', // admin
  E: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', // vient de s'inscrire par email, pas de profil
  F: 'ffffffff-ffff-4fff-8fff-ffffffffffff', // compte ancien sans profil
};
const S1 = '11111111-1111-4111-8111-111111111111';
const S2 = '22222222-2222-4222-8222-222222222222';
const SYS = '00000000-0000-0000-0000-000000000000';

async function setup(applyMigrations) {
  await db.exec(read(join(here, 'stubs.sql')));
  const baseline = read(join(MIG, '20261210000000_structure_initiale.sql'))
    .replaceAll('<CLE_RETIREE_DU_DEPOT>', 'sb_secret_TESTKEY_abc123')
    .replace(/^alter publication.*$/m, '');
  await db.exec(baseline);
  await db.exec(`
    insert into auth.users (id, created_at) values
      ('${U.A}', now() - interval '30 days'), ('${U.B}', now() - interval '30 days'),
      ('${U.C}', now() - interval '30 days'), ('${U.D}', now() - interval '30 days'),
      ('${U.E}', now()), ('${U.F}', now() - interval '30 days');
    insert into public.profiles (id, prenom, is_admin) values
      ('${U.A}', 'Alice', false), ('${U.B}', 'Bruno', false), ('${U.C}', 'Chloé', false), ('${U.D}', 'Admin', true);
    insert into public.sorties (id, titre, createur_id) values ('${S1}', 'Sortie S1', '${U.A}'), ('${S2}', 'Sortie S2', '${U.C}');
    insert into public.participations (sortie_id, user_id) values ('${S1}', '${U.B}');
    insert into public.messages (id, sortie_id, user_id, contenu) values
      ('a1111111-0000-4000-8000-000000000001', '${S1}', '${U.A}', 'Salut'),
      ('a1111111-0000-4000-8000-000000000002', '${S1}', '${U.B}', 'Hello'),
      ('a1111111-0000-4000-8000-000000000003', '${S2}', '${U.C}', 'Message S2');
    insert into public.partnerships (requester_id, addressee_id, status) values ('${U.A}', '${U.B}', 'accepted');
    insert into public.direct_messages (id, sender_id, receiver_id, contenu) values
      ('d1111111-0000-4000-8000-000000000001', '${U.A}', '${U.B}', 'Message privé');
    insert into public.push_tokens (user_id, token) values ('${U.A}', 'ExponentPushToken[A]'), ('${U.B}', 'ExponentPushToken[B]');
    insert into public.reports (reporter_id, reported_user_id, reason) values ('${U.B}', '${U.C}', 'spam');
    insert into public.conversation_reads (sortie_id, user_id) values ('${S1}', '${U.B}');
    insert into public.notifications (user_id, type, actor_id) values ('${U.A}', 'test', '${U.B}');
    insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '${U.B}-1.jpg', '${U.B}');
  `);
  if (applyMigrations) {
    for (const f of ['20261210000100_securite_rls_tables.sql', '20261210000200_securite_stockage.sql', '20261210000300_securite_fonctions_notification.sql']) {
      await db.exec(read(join(MIG, f)));
    }
  }
}

async function as(who, sql) {
  return db.transaction(async (tx) => {
    if (who === 'anon') {
      await tx.exec(`set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true);`);
    } else if (who !== 'postgres') {
      await tx.exec(`set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${U[who]}","role":"authenticated"}', true);`);
    }
    return tx.query(sql);
  });
}

let pass = 0, fail = 0;
const failures = [];
async function t(name, who, sql, expect) {
  let res, err;
  try { res = await as(who, sql); } catch (e) { err = e; }
  let ok, got;
  if (expect === 'error') { ok = !!err; got = err ? 'erreur : ' + err.message.slice(0, 90) : `ok (${res.rows.length} lignes, ${res.affectedRows} modifiées)`; }
  else if (err) { ok = false; got = 'erreur : ' + err.message; }
  else if ('rows' in expect) { got = `${res.rows.length} lignes`; ok = res.rows.length === expect.rows; }
  else if ('affected' in expect) { got = `${res.affectedRows} modifiées`; ok = res.affectedRows === expect.affected; }
  else if ('value' in expect) { const v = Object.values(res.rows[0] ?? {})[0]; got = JSON.stringify(v); ok = JSON.stringify(v) === JSON.stringify(expect.value); }
  if (ok) pass++; else { fail++; failures.push(`  ✗ [${who}] ${name} → attendu ${JSON.stringify(expect)}, obtenu ${got}`); }
  if (process.env.VERBOSE) console.log(`${ok ? '✓' : '✗'} [${who}] ${name} → ${got}`);
}

// ─── Avant les migrations : on vérifie que le banc reproduit bien la faille ──
await setup(false);
await t('AVANT : un visiteur lit les messages privés', 'anon', `select * from direct_messages`, { rows: 1 });
await t('AVANT : un visiteur lit les jetons', 'anon', `select * from push_tokens`, { rows: 2 });
const avant = { pass, fail, failures: [...failures] };

// ─── Après les migrations ────────────────────────────────────────────────────
await db.close();
db = new PGlite();
pass = 0; fail = 0; failures.length = 0;
await setup(true);

// Visiteur non connecté
for (const tb of ['profiles', 'sorties', 'participations', 'messages', 'direct_messages', 'direct_reads', 'conversation_reads', 'notifications', 'partnerships', 'push_tokens', 'blocked_users', 'reports']) {
  await t(`visiteur : ne lit rien dans ${tb}`, 'anon', `select * from ${tb}`, { rows: 0 });
}
await t('visiteur : ne peut pas supprimer de sortie', 'anon', `delete from sorties`, { affected: 0 });
await t('visiteur : ne peut pas écrire de message', 'anon', `insert into messages (sortie_id, user_id, contenu) values ('${S1}', '${U.A}', 'pirate')`, 'error');
await t('visiteur : ne peut pas vider une table (TRUNCATE)', 'anon', `truncate sorties cascade`, 'error');
await t('visiteur : ne lit pas la liste des fichiers', 'anon', `select * from storage.objects`, { rows: 0 });
await t('visiteur : ne peut pas envoyer de fichier', 'anon', `insert into storage.objects (bucket_id, name) values ('avatars', 'x.jpg')`, 'error');
await t('visiteur : ne peut pas modifier un fichier', 'anon', `update storage.objects set name = 'hack.jpg'`, { affected: 0 });
await t('visiteur : ne lit pas le Vault', 'anon', `select * from vault.decrypted_secrets`, 'error');
await t('visiteur : ne peut pas appeler les fonctions de trigger', 'postgres', `select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute')`, { value: 0 });
// Inscription par email (pas encore de session)
await t('inscription email : crée le profil du compte qui vient d\'être créé', 'anon', `insert into profiles (id, prenom, onboarding_completed) values ('${U.E}', 'Emma', false)`, { affected: 1 });
await t('inscription email : impossible pour un compte ancien', 'anon', `insert into profiles (id, prenom) values ('${U.F}', 'Faux')`, 'error');
await t('inscription email : impossible de recréer un profil existant', 'anon', `insert into profiles (id, prenom) values ('${U.A}', 'Faux')`, 'error');
await t('inscription : is_admin forcé à false', 'postgres', `select is_admin from profiles where id = '${U.E}'`, { value: false });

// Profils
await t('A lit tous les profils', 'A', `select id from profiles`, { rows: 5 });
await t('A modifie son profil', 'A', `update profiles set ville = 'Lyon' where id = '${U.A}'`, { affected: 1 });
await t('A ne modifie pas le profil de B', 'A', `update profiles set ville = 'Pirate' where id = '${U.B}'`, { affected: 0 });
await t('A tente de se mettre admin', 'A', `update profiles set is_admin = true where id = '${U.A}'`, { affected: 1 });
await t('… et reste non admin', 'postgres', `select is_admin from profiles where id = '${U.A}'`, { value: false });
await t('A fait un upsert de son profil (onboarding)', 'A', `insert into profiles (id, prenom, ville, onboarding_completed) values ('${U.A}', 'Alice', 'Lyon', true) on conflict (id) do update set ville = excluded.ville, onboarding_completed = excluded.onboarding_completed returning id`, { rows: 1 });
await t('A ne peut pas créer un profil pour F', 'A', `insert into profiles (id, prenom) values ('${U.F}', 'Faux')`, 'error');
await t('A ne supprime pas le profil de C', 'A', `delete from profiles where id = '${U.C}'`, { affected: 0 });

// Sorties
await t('C lit toutes les sorties (feed, carte)', 'C', `select id from sorties`, { rows: 2 });
await t('A crée une sortie à son nom', 'A', `insert into sorties (titre, createur_id) values ('Nouvelle', '${U.A}')`, { affected: 1 });
await t('A ne crée pas de sortie au nom de B', 'A', `insert into sorties (titre, createur_id) values ('Fausse', '${U.B}')`, 'error');
await t('A modifie sa sortie', 'A', `update sorties set titre = 'S1 modifiée' where id = '${S1}'`, { affected: 1 });
await t('B ne modifie pas la sortie de A', 'B', `update sorties set titre = 'pirate' where id = '${S1}'`, { affected: 0 });
await t('A ne transfère pas sa sortie à B', 'A', `update sorties set createur_id = '${U.B}' where id = '${S1}'`, 'error');
await t('C ne supprime pas la sortie de A', 'C', `delete from sorties where id = '${S1}'`, { affected: 0 });

// Participations
await t('C voit les participants de S1', 'C', `select user_id from participations where sortie_id = '${S1}'`, { rows: 1 });
await t('C ne lit pas le chat de S1 avant de rejoindre', 'C', `select id from messages where sortie_id = '${S1}'`, { rows: 0 });
await t('C rejoint S1', 'C', `insert into participations (sortie_id, user_id) values ('${S1}', '${U.C}')`, { affected: 1 });
await t('… le créateur A reçoit une notification', 'A', `select id from notifications where type = 'new_participant' and actor_id = '${U.C}'`, { rows: 1 });
await t('… et la fonction de notification est appelée avec la clé du Vault', 'postgres', `select headers->>'Authorization' as h from net.calls where url like '%notify-new-participant' order by id desc limit 1`, { value: 'Bearer sb_secret_TESTKEY_abc123' });
await t('C ne peut pas inscrire B à S2', 'C', `insert into participations (sortie_id, user_id) values ('${S2}', '${U.B}')`, 'error');
await t('C lit maintenant le chat de S1', 'C', `select id from messages where sortie_id = '${S1}'`, { rows: 2 });
await t('B ne retire pas C de S1', 'B', `delete from participations where sortie_id = '${S1}' and user_id = '${U.C}'`, { affected: 0 });

// Messages de groupe
await t('B ne lit pas le chat de S2', 'B', `select id from messages where sortie_id = '${S2}'`, { rows: 0 });
await t('B écrit dans le chat de S1', 'B', `insert into messages (sortie_id, user_id, contenu) values ('${S1}', '${U.B}', 'On part à 8h') returning id`, { rows: 1 });
await t('… la fonction de notification est appelée avec la clé du Vault', 'postgres', `select headers->>'Authorization' as h from net.calls where url like '%notify-new-message' order by id desc limit 1`, { value: 'Bearer sb_secret_TESTKEY_abc123' });
await t('B écrit un message système (« X a rejoint »)', 'B', `insert into messages (sortie_id, user_id, contenu) values ('${S1}', '${SYS}', 'Chloé a rejoint')`, { affected: 1 });
await t('B ne parle pas au nom de A', 'B', `insert into messages (sortie_id, user_id, contenu) values ('${S1}', '${U.A}', 'faux')`, 'error');
await t('B n\'écrit pas dans le chat de S2', 'B', `insert into messages (sortie_id, user_id, contenu) values ('${S2}', '${U.B}', 'intrus')`, 'error');
await t('B masque son message', 'B', `update messages set deleted = true where id = 'a1111111-0000-4000-8000-000000000002'`, { affected: 1 });
await t('B ne masque pas le message de A', 'B', `update messages set deleted = true where id = 'a1111111-0000-4000-8000-000000000001'`, { affected: 0 });
await t('B ne supprime pas définitivement un message', 'B', `delete from messages where sortie_id = '${S1}'`, { affected: 0 });
await t('B met à jour son « lu jusqu\'à » (upsert)', 'B', `insert into conversation_reads (sortie_id, user_id, last_read_at) values ('${S1}', '${U.B}', now()) on conflict (sortie_id, user_id) do update set last_read_at = excluded.last_read_at`, { affected: 1 });
await t('B ne voit que ses « lu jusqu\'à »', 'B', `select id from conversation_reads`, { rows: 1 });
await t('C ne voit pas les « lu jusqu\'à » de B', 'C', `select id from conversation_reads`, { rows: 0 });

// Messages privés
await t('B lit le message privé de A', 'B', `select id from direct_messages`, { rows: 1 });
await t('C ne lit pas les messages privés de A et B', 'C', `select id from direct_messages`, { rows: 0 });
await t('B répond à A (partenaires)', 'B', `insert into direct_messages (sender_id, receiver_id, contenu) values ('${U.B}', '${U.A}', 'Ok !') returning id`, { rows: 1 });
await t('C n\'écrit pas à A (pas partenaires)', 'C', `insert into direct_messages (sender_id, receiver_id, contenu) values ('${U.C}', '${U.A}', 'spam')`, 'error');
await t('C n\'écrit pas au nom de A', 'C', `insert into direct_messages (sender_id, receiver_id, contenu) values ('${U.A}', '${U.B}', 'faux')`, 'error');
await t('A masque son message privé', 'A', `update direct_messages set deleted = true where id = 'd1111111-0000-4000-8000-000000000001'`, { affected: 1 });
await t('B ne masque pas le message privé de A', 'B', `update direct_messages set deleted = false where id = 'd1111111-0000-4000-8000-000000000001'`, { affected: 0 });
await t('A met à jour son « lu » privé (upsert)', 'A', `insert into direct_reads (user_id, partner_id, last_read_at) values ('${U.A}', '${U.B}', now()) on conflict (user_id, partner_id) do update set last_read_at = excluded.last_read_at`, { affected: 1 });
await t('A n\'écrit pas le « lu » de B', 'A', `insert into direct_reads (user_id, partner_id) values ('${U.B}', '${U.A}')`, 'error');

// Partenaires et notifications
await t('B voit le partenariat accepté A-B', 'B', `select id from partnerships`, { rows: 1 });
await t('C demande A en partenaire', 'C', `insert into partnerships (requester_id, addressee_id, status) values ('${U.C}', '${U.A}', 'pending')`, { affected: 1 });
await t('C ne peut pas créer un partenariat déjà accepté', 'C', `insert into partnerships (requester_id, addressee_id, status) values ('${U.C}', '${U.B}', 'accepted')`, 'error');
await t('B ne voit pas la demande en attente C→A', 'B', `select id from partnerships where status = 'pending'`, { rows: 0 });
await t('C n\'accepte pas sa propre demande', 'C', `update partnerships set status = 'accepted' where requester_id = '${U.C}' and addressee_id = '${U.A}'`, { affected: 0 });
await t('A voit la notification de demande', 'A', `select id from notifications where type = 'partner_request'`, { rows: 1 });
await t('C ne voit pas les notifications de A', 'C', `select id from notifications where user_id = '${U.A}'`, { rows: 0 });
await t('A marque ses notifications comme lues', 'A', `update notifications set read = true where user_id = '${U.A}'`, { affected: 4 });
await t('C ne crée pas de fausse notification', 'C', `insert into notifications (user_id, type) values ('${U.A}', 'faux')`, 'error');
// Colonnes : on ne détourne pas une ligne qu'on a le droit de modifier
await t("A ne transforme pas la demande de C en partenariat avec D", 'A', `update partnerships set requester_id = '${U.D}', status = 'accepted' where requester_id = '${U.C}' and addressee_id = '${U.A}'`, 'error');
await t("A ne redirige pas un message privé vers C", 'A', `update direct_messages set receiver_id = '${U.C}' where id = 'd1111111-0000-4000-8000-000000000001'`, 'error');
await t("B ne déplace pas son message dans le chat de S2", 'B', `update messages set sortie_id = '${S2}' where id = 'a1111111-0000-4000-8000-000000000002'`, 'error');
await t("A ne réécrit pas le contenu d'une notification", 'A', `update notifications set type = 'faux' where user_id = '${U.A}'`, 'error');
await t('A accepte la demande de C', 'A', `update partnerships set status = 'accepted', updated_at = now() where requester_id = '${U.C}' and addressee_id = '${U.A}'`, { affected: 1 });
await t('… C reçoit la notification d\'acceptation', 'C', `select id from notifications where type = 'partner_accepted'`, { rows: 1 });
await t('B compte les partenaires de A (profil public)', 'B', `select id from partnerships where status = 'accepted' and (requester_id = '${U.A}' or addressee_id = '${U.A}')`, { rows: 2 });
await t('B ne supprime pas le partenariat A-C', 'B', `delete from partnerships where requester_id = '${U.C}'`, { affected: 0 });
await t('C retire le partenariat avec A', 'C', `delete from partnerships where requester_id = '${U.C}' and addressee_id = '${U.A}'`, { affected: 1 });

// Jetons de notification
await t('A enregistre son jeton (upsert)', 'A', `insert into push_tokens (user_id, token) values ('${U.A}', 'ExponentPushToken[A2]') on conflict (user_id) do update set token = excluded.token`, { affected: 1 });
await t('A ne voit que son jeton', 'A', `select token from push_tokens`, { rows: 1 });
await t('A n\'écrit pas le jeton de B', 'A', `insert into push_tokens (user_id, token) values ('${U.B}', 'pirate') on conflict (user_id) do update set token = excluded.token`, 'error');

// Blocages et signalements
await t('A bloque C', 'A', `insert into blocked_users (blocker_id, blocked_id) values ('${U.A}', '${U.C}')`, { affected: 1 });
await t('C ne voit pas qu\'il est bloqué', 'C', `select id from blocked_users`, { rows: 0 });
await t('A débloque C', 'A', `delete from blocked_users where blocker_id = '${U.A}' and blocked_id = '${U.C}'`, { affected: 1 });
await t('C signale un message', 'C', `insert into reports (reporter_id, reported_user_id, reason) values ('${U.C}', '${U.B}', 'test')`, { affected: 1 });
await t('C ne lit pas les signalements', 'C', `select id from reports`, { rows: 0 });
await t('C ne signale pas au nom de B', 'C', `insert into reports (reporter_id, reason) values ('${U.B}', 'faux')`, 'error');

// Admin
await t('admin : voit les signalements', 'D', `select id from reports`, { rows: 2 });
await t('admin : voit tous les messages (statistiques)', 'D', `select sortie_id from messages`, { rows: 5 });
await t('admin : modère la sortie S2 (messages, participations, sortie)', 'D', `with m as (delete from messages where sortie_id = '${S2}' returning 1), p as (delete from participations where sortie_id = '${S2}' returning 1) delete from sorties where id = '${S2}'`, { affected: 1 });
await t('admin : supprime un profil', 'D', `delete from profiles where id = '${U.E}'`, { affected: 1 });

// Créateur
await t('A retire C de sa sortie', 'A', `delete from participations where sortie_id = '${S1}' and user_id = '${U.C}'`, { affected: 1 });
await t('B quitte S1', 'B', `delete from participations where sortie_id = '${S1}' and user_id = '${U.B}'`, { affected: 1 });
await t('A supprime sa sortie', 'A', `delete from sorties where id = '${S1}'`, { affected: 1 });

// Stockage
await t('A envoie sa photo de profil', 'A', `insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '${U.A}-123.jpg', '${U.A}') returning id`, { rows: 1 });
await t('A remplace sa photo (upsert)', 'A', `insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '${U.A}-123.jpg', '${U.A}') on conflict (bucket_id, name) do update set created_at = now() returning id`, { rows: 1 });
await t('A n\'envoie pas une photo au nom de B', 'A', `insert into storage.objects (bucket_id, name, owner_id) values ('avatars', '${U.B}-999.jpg', '${U.A}')`, 'error');
await t('A ne remplace pas la photo de B', 'A', `update storage.objects set name = '${U.B}-1-hack.jpg' where name = '${U.B}-1.jpg'`, { affected: 0 });
await t('A ne supprime pas la photo de B', 'A', `delete from storage.objects where name = '${U.B}-1.jpg'`, { affected: 0 });
await t('A envoie une photo en message privé', 'A', `insert into storage.objects (bucket_id, name, owner_id) values ('ride-media', 'dm/${U.A}_123.jpg', '${U.A}') returning id`, { rows: 1 });
await t('A n\'envoie pas de média au nom de B', 'A', `insert into storage.objects (bucket_id, name, owner_id) values ('ride-media', 'dm/${U.B}_123.jpg', '${U.A}')`, 'error');
await t("C n'envoie pas de photo dans un dossier inconnu", 'C', `insert into storage.objects (bucket_id, name, owner_id) values ('ride-media', 'NEWS/${U.C}_1.jpg', '${U.C}')`, 'error');
await db.exec(`insert into sorties (id, titre, createur_id) values ('${S2}', 'S2 bis', '${U.C}')`);
await t('C envoie une photo dans le chat de S2 (sa sortie)', 'C', `insert into storage.objects (bucket_id, name, owner_id) values ('ride-media', '${S2}/${U.C}_1.jpg', '${U.C}') returning id`, { rows: 1 });
await t('B n\'envoie pas de photo dans le chat de S2', 'B', `insert into storage.objects (bucket_id, name, owner_id) values ('ride-media', '${S2}/${U.B}_1.jpg', '${U.B}')`, 'error');
await t('A ne liste que ses fichiers', 'A', `select name from storage.objects`, { rows: 2 });

// Fonctions et Vault
await t('membre : ne lit pas le Vault', 'A', `select * from vault.decrypted_secrets`, 'error');
await t('membre : ne peut pas appeler les fonctions de trigger', 'postgres', `select count(*)::int from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', oid, 'execute')`, { value: 0 });
await t('la clé est bien dans le Vault', 'postgres', `select count(*)::int from vault.secrets where name = 'notify_edge_function_key' and secret = 'sb_secret_TESTKEY_abc123'`, { value: 1 });
await t('la clé n\'est plus écrite dans les fonctions', 'postgres', `select count(*)::int from pg_proc where prosrc like '%sb_secret_%'`, { value: 0 });
await t('RLS active sur les 12 tables', 'postgres', `select count(*)::int from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity`, { value: 12 });

console.log(`AVANT migrations : ${avant.pass} faille(s) reproduite(s), ${avant.fail} écart(s)`);
avant.failures.forEach((f) => console.log(f));
console.log(`APRÈS migrations : ${pass} tests réussis, ${fail} échec(s)`);
failures.forEach((f) => console.log(f));
process.exit(fail || avant.fail ? 1 : 0);
