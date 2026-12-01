# Comptes — Ivoire Toit (environnement local)

> ⚠️ **Aucun mot de passe réel n'est contenu dans ce fichier.**
> Les mots de passe sont **hachés** côté serveur (bcrypt) et ne sont pas récupérables.
> Base locale de développement : `backend/ivoiretoit.db`.

## Comptes présents dans la base locale

| Email | Nom | Rôle |
|---|---|---|
| demo-admin@ivoiretoit.ci | Koffi Admin | super_admin |
| vendeur1@ivoiretoit.ci | Vendeur Un | seller |
| vendeur2@ivoiretoit.ci | Vendeur Deux | seller |
| acheteur@ivoiretoit.ci | Acheteur Démo | buyer |

Les 3 nouveaux comptes (2 vendeurs + 1 acheteur) sont `is_active=1`, `is_verified=1`,
avec mot de passe **fort généré** et **haché bcrypt**.

**Mots de passe générés des nouveaux comptes :** écrits **une seule fois** dans un fichier
local **hors du dépôt** (non committé, non répété dans les messages) :
`C:\Users\HP\AppData\Local\Temp\opencode\comptes-demo-locaux.txt` — à lire puis à supprimer.

> Les comptes `demo-seller*` / `demo-buyer*` et `demo-admin` démo historiques :
> seul `demo-admin@ivoiretoit.ci` conserve son identifiant d'origine. Les 16 annonces
> précédemment détenues par les vendeurs supprimés restent détenues par l'admin ; les
> nouveaux vendeurs partent sans annonce.

## Connexion démo locale

`frontend/html/DEMO_LOGIN.html` référence d'anciens noms de comptes ; seul
`demo-admin@ivoiretoit.ci` y fonctionne. Pour les nouveaux comptes, connecte-toi via
`#/connexion` avec l'email + le mot de passe du fichier local. Le mot de passe partagé
local `MOT_DE_PASSE` de `DEMO_LOGIN.html` ne concerne que l'admin démo.

## Obtenir un mot de passe connu

1. **Réinitialisation** : `#/mot-de-passe-oublie` ou l'API d'authentification
   (8 caractères minimum, cf. `frontend/js/pages/account.js` / `auth.js`).
2. **Nouveau compte** : `#/inscription`, ou demander à l'agent de créer un compte avec
   un mot de passe que vous choisissez.

## Hygiène

- Ne commitez pas ce fichier avec des secrets ajoutés.
- La base (`*.db`) et les sauvegardes sont ignorées par git.
- Les mots de passe sont hachés côté serveur (cf. page Confidentialité).
