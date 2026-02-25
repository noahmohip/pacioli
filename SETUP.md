# Firebase Setup Guide
## Google Sign-In + Progress Tracking for Pacioli

This guide takes about 5–10 minutes. Everything is free on Firebase's Spark plan.

---

## Site Structure

| File | Description |
|------|-------------|
| `index.html` | Home page — chapter grid, auth |
| `chapter1.html` | Chapter 1: Intro to Accounting & Business |
| `chapter2.html` | Chapter 2: Analyzing Transactions |
| `dashboard.html` | Student dashboard — streaks, progress, mastery tests |
| `logo-pacioli.png` | Logo (keep in same folder) |

All four HTML files share **the same Firebase project and config.**

---

## Step 1 — Create a Firebase Project

1. Go to https://console.firebase.google.com
2. Click **Add project**, name it `pacioli`
3. Google Analytics is optional — fine to disable it

## Step 2 — Enable Google Sign-In

1. Sidebar → **Authentication** → **Get started**
2. **Sign-in method** → **Google** → toggle on → Save

## Step 3 — Create Firestore Database

1. Sidebar → **Firestore Database** → **Create database**
2. Choose **Start in test mode** → pick your region → Enable

## Step 4 — Add Your Domain

1. **Authentication → Settings → Authorized domains** → **Add domain**
2. Enter your GitHub Pages domain (e.g. `noahmohip.github.io`

## Step 5 — Get Your Config

1. ⚙️ gear → **Project settings** → **Your apps** → **(</>) Web icon**
2. Copy the config object shown

## Step 6 — Paste Config into All Four Files

Each file has a Firebase config block. Replace the placeholder values:

- **chapter1.html** — search for `REPLACE_WITH_YOUR_API_KEY`
- **chapter2.html** — search for `cfg = {`
- **index.html** — search for `firebaseConfig = {`
- **dashboard.html** — search for `firebaseConfig = {`

All four must have identical values — they all use the same Firebase project.

## Step 7 — Deploy

```bash
git add .
git commit -m "Deploy Pacioli"
git push
```

Your site will be live at: **https://noahmohip.github.io/pacioli**

> Make sure GitHub Pages is set to deploy from the `main` branch root in repo Settings → Pages.

```bash
# (remove duplicate push below)
git push
```

---

## What Gets Saved

| Data | Firestore Collection | When |
|------|---------------------|------|
| Ch1 checklist (12 items) + recap score | `progress/{userId}` | On checkbox / quiz submit |
| Ch2 checklist (17 items) | `progress2/{userId}` | On checkbox click |
| Dashboard streaks + mastery test scores | `users/{userId}` | On visit + test completion |

---

## Firestore Security Rules (Recommended)

Replace test-mode rules in **Firestore → Rules**:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /progress/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /progress2/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

---

## Troubleshooting

- **"Domain not authorized"** → Add your domain in Step 4
- **Pop-up closes immediately** → Disable pop-up blocker in browser
- **Progress not saving** → Check DevTools console; verify Firestore was created (Step 3)
- **Ch2 progress not on dashboard** → Ensure all four files have identical Firebase config
