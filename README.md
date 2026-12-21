# EnvSwitcher

Extension Chrome pour basculer entre les environnements (DEV / STAGING / PROD…) de vos plateformes.

## Installation

1. Téléchargez [`env-switcher.zip`](https://github.com/mathiouu/chrome-env-switcher/releases/latest/download/env-switcher.zip).
2. Décompressez-le dans un dossier **permanent** (ex. `~/EnvSwitcher`) : Chrome charge l'extension depuis ce dossier.
3. Ouvrez `chrome://extensions`, activez le **mode développeur**, puis **Charger l'extension non empaquetée** → choisissez le dossier.

## Utilisation

`Alt+Shift+E` (⌥⇧E sur Mac) ouvre le popup, modifiable dans `chrome://extensions/shortcuts`. Tapez une partie du nom de la plateforme et de l'environnement (ex. « air prod »), puis **Entrée** ; **↑↓** pour choisir un autre résultat, **⌘/Ctrl+Entrée** pour un nouvel onglet.

## Rôles AWS

EnvSwitcher reprend [AWS Extend Switch Roles](https://github.com/tilfinltd/aws-extend-switch-roles) : collez votre configuration dans **Paramètres → Rôles AWS**, au format `~/.aws/config` ([documentation du format](https://github.com/tilfinltd/aws-extend-switch-roles#configuration)). Celle d'AWS Extend Switch Roles fonctionne telle quelle.

- **Sur la console AWS**, le popup liste les rôles accessibles depuis le compte connecté ; un clic (ou Entrée) change de rôle dans l'onglet. En console multi-sessions, le rôle s'ouvre dans un nouvel onglet, regroupé par rôle si l'option est cochée.
- **Ailleurs**, la recherche trouve aussi les rôles (ex. « aws prod ») et ouvre la page AWS « Switch Role » pré-remplie.
- Une autre extension peut envoyer la configuration ([API externe](https://github.com/tilfinltd/aws-extend-switch-roles/wiki/External-API#config-sender-extension)) si son identifiant est autorisé dans les paramètres.

Non repris : le Config Hub (aesr.dev), la synchronisation entre navigateurs et le retour automatique au dernier rôle. Le code de changement de rôle est adapté d'AWS Extend Switch Roles, © Toshimitsu Takahashi (Tilfin Ltd.), licence MIT.

## Mise à jour

Quand une nouvelle version sort, un bandeau orange « Mise à jour disponible » apparaît dans le popup.

- **Première fois :** le bouton **Mettre à jour** ouvre les paramètres. Cliquez sur **Mettre à jour vers vX.Y.Z**, puis choisissez le dossier de l'extension, celui indiqué dans `chrome://extensions` (« Charger depuis »). Chrome demande l'accès en écriture : choisissez **Autoriser à chaque visite** pour ne plus le voir. L'extension se met à jour et redémarre.
- **Ensuite :** un seul clic sur **Mettre à jour** dans le popup suffit. Si Chrome a oublié l'autorisation, le bouton renvoie vers les paramètres pour la redonner.

La configuration est conservée : le dossier ne change pas, donc l'ID de l'extension non plus.

<details>
<summary>Mise à jour manuelle</summary>

Décompressez le nouveau zip **par-dessus le dossier de l'extension**, celui indiqué dans `chrome://extensions` (« Charger depuis »), puis cliquez sur ↻. Sur macOS, l'Utilitaire d'archive crée un dossier « … 2 » au lieu d'écraser : passez plutôt par le terminal, en remplaçant le chemin par le vôtre :

```sh
DIR="/chemin/indiqué/dans/chrome-extensions"
curl -L https://github.com/mathiouu/chrome-env-switcher/releases/latest/download/env-switcher.zip -o /tmp/es.zip && unzip -o /tmp/es.zip -d "$DIR"
```
</details>

## Développement

Node ≥ 22 (`nvm use`), pnpm.

- `pnpm dev` : mode dev avec HMR
- `pnpm build` : build dans `dist/chrome-mv3/`
- `pnpm test`, `pnpm compile`

Les builds locaux s'appellent « EnvSwitcher (DEV) » et ne proposent jamais de mise à jour : on les met à jour avec `git pull && pnpm build`.

### Publier une version

1. Bumpez `version` dans `package.json`, puis committez avec le message `chore(release): X.Y.Z`.
2. `git tag vX.Y.Z && git push origin main --tags`

La GitHub Action `release.yml` teste, build et publie la release avec `env-switcher.zip`.
