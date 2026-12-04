# Passage des réservations à 45 minutes

Cette copie est destinée aux essais. Elle utilise la configuration Supabase du projet d’origine. Pour tester dans un navigateur, remplacez l’URL et la clé publique du client Supabase par celles d’un projet de test avant de lancer le site.

## Choix retenus

- Les lignes ouvertes d’`availability` restent des blocs d’ouverture d’une heure, pilotés depuis la grille existante. Les blocs contigus forment une plage. Chaque période libre est découpée en créneaux successifs de 45 minutes, alignés sur le quart d’heure, sans chevauchement.
- Les rendez-vous présents à la migration reçoivent 60 minutes. Les nouvelles insertions reçoivent 45 minutes en base. Les reports conservent la durée stockée. Une contrainte d’exclusion PostgreSQL protège l’agenda contre les chevauchements.
- La migration suppose qu’une ligne inactive au même début qu’un rendez-vous avait été désactivée par l’ancien parcours de réservation. Elle la rétablit comme plage d’ouverture. Les lignes inactives sans rendez-vous restent fermées. Faire valider cette correspondance et les horaires atypiques avant utilisation sur des données réelles.
- Les insertions et modifications continuent de passer par la table `appointments` avec les règles d’accès existantes. Vérifier également les webhooks ou scénarios externes qui observaient les écritures d’`availability`.
- Les heures de réservation sont interprétées dans le fuseau Europe/Paris. Le schéma fourni ne comporte qu’un agenda. Tous les rendez-vous enregistrés y bloquent leur intervalle, conformément au parcours actuel observé dans le code. Vérifier les valeurs de statut de la base réelle.

## Vérification avant bascule

La compilation Vite et la migration ont été vérifiées localement. Un essai avec deux connexions PostgreSQL 17 a confirmé qu’une seule des deux insertions simultanées sur des créneaux qui se chevauchent est enregistrée. Les essais ont utilisé des données fictives.

1. Vérifier les résultats de `supabase/audit_lecture_seule.sql`. Examiner en particulier les heures non valides, les chevauchements historiques, les règles d’accès et le déclenchement des mails. Le script de migration exige PostgreSQL 14 ou ultérieur.
2. Essayer la migration et ce site sur une base de test. Vérifier les réservations clientes, les reports, les annulations côté admin et les mails avec des données fictives. Configurer les notifications de test pour éviter tout envoi aux vrais clients.
3. Après validation explicite, sauvegarder la base et coordonner la migration avec le déploiement du site. Suspendre brièvement les écritures de réservation de l’ancien site pendant la bascule. L’ancien site modifie `availability.active` lors de la réservation et ne doit pas coexister avec le nouveau parcours.
4. Si la migration rencontre une heure invalide ou un chevauchement historique, toute la transaction échoue. Examiner les lignes concernées avant de reprendre. Une fois les premières réservations de 45 minutes prises, conserver leurs durées lors de toute correction ou marche arrière.
