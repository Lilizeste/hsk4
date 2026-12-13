# 汉语之路 · HSK 4

Application personnelle de préparation au **HSK 4 nouvelle formule** (syllabus officiel 2025) : 1 019 mots, 95 points de grammaire, 441 caractères à reconnaître, 400 à écrire, 2 examens blancs.

Elle s'installe sur le téléphone comme une application, avec son icône, et fonctionne **hors ligne**. Elle est hébergée gratuitement par **GitHub Pages**.

## Installation (une seule fois, environ 10 minutes)

### 1. Créer le dépôt
1. Créez un compte gratuit sur github.com (ou connectez-vous).
2. En haut à droite, ouvrez le menu **+** puis **New repository**.
3. Pour le nom du dépôt (**Repository name**), tapez par exemple `hsk4`.
4. Choisissez la visibilité **Public**. C'est obligatoire avec un compte gratuit pour utiliser GitHub Pages. Le site ne contient aucune donnée personnelle : votre progression reste sur votre téléphone.
5. Cliquez sur **Create repository**.

### 2. Déposer les fichiers
1. Dans le dépôt, cliquez sur le lien **uploading an existing file**, ou bien sur **Add file**, puis **Upload files**.
2. Glissez-y **tous les fichiers** de ce dossier (16 fichiers, aucun sous-dossier) : `index.html`, `app.js`, `app.css`, `data.js`, `strokes.js`, `sw.js`, `manifest.webmanifest`, `README.md`, et les 8 images `.png` (le logo). Vérifiez après l'envoi que les fichiers `.png` apparaissent bien dans la liste du dépôt.
3. Cliquez sur **Commit changes**.

> Le fichier `.nojekyll` peut être masqué par votre ordinateur, car son nom commence par un point. Il n'est pas indispensable.

> Sur un ordinateur, c'est plus simple. Sur téléphone, l'envoi d'un dossier entier est souvent impossible.

### 3. Activer GitHub Pages
1. Dans le dépôt : **Settings**, puis **Pages**, dans la section « Code, planning, and automation » à gauche.
2. Sous **Build and deployment**, puis **Source**, choisissez **Deploy from a branch**.
3. Pour la branche (**Branch**), choisissez `main` puis le dossier `/ (root)`, et cliquez sur **Save**.
4. Après quelques minutes (jusqu'à 10), l'adresse s'affiche, par exemple :
   `https://VOTRE-NOM.github.io/hsk4/`

### 4. Installer sur le téléphone
- **iPhone :** ouvrez l'adresse dans **Safari**, touchez **Partager** ⬆️, puis **Sur l'écran d'accueil**, puis **Ajouter**.
- **Android :** ouvrez l'adresse dans **Chrome**, ouvrez le menu **⋮**, puis **Installer l'application** (ou **Ajouter à l'écran d'accueil**).

L'icône 汉 4 apparaît. L'application s'ouvre en plein écran et marche sans connexion après la première ouverture.

## Mettre à jour l'application
Remplacez les fichiers dans le dépôt (**Add file**, puis **Upload files**, ce qui écrase les anciens), puis rouvrez l'application une fois avec une connexion. Votre progression est conservée.

## Sauvegarde
Votre progression est enregistrée **dans le téléphone**, dans le stockage de l'application. Rien n'est envoyé à GitHub.

Dans **Profil**, puis **Sauvegarde**, utilisez **Exporter**, ou **Copier** pour coller le texte dans vos Notes, au moins une fois par semaine. Faites-le aussi avant de changer de téléphone ou de supprimer l'application.

## Crédits
- Vocabulaire, caractères et grammaire : syllabus officiel 《HSK考试大纲》 (CLEC, 2025).
- Décomposition des caractères et ordre des traits : projet open source *Make Me a Hanzi* (données Arphic PL, licence libre).
- Algorithme de révision : FSRS-4.5 (open-spaced-repetition), avec ses paramètres par défaut.
