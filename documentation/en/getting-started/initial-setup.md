<!-- guide-source-ko: sha256-1f0384c05ae86a9c -->
# Initial setup

Altsis is installed. Now you create the first owner account and sign in. Finish the [Installation guide](installation.md) first.

---

## Contents

1. [Create the owner account](#1-create-the-owner-account)
2. [Sign in](#2-sign-in)
3. [If you forget the owner password](#3-if-you-forget-the-owner-password)
4. [Check the initial setup](#4-check-the-initial-setup)

---

## Overview

Altsis is built for **many academies**. At the top is the `root` academy, and its owner creates and manages the other academies.

```
root academy (owner)
├── Academy A
│   ├── School A-1
│   └── School A-2
└── Academy B
    └── School B-1
```

The backend script `create-owner` creates the `root` academy and the first owner account together. You do not need to put documents into the database by hand or change the code that checks passwords.

---

## 1. Create the owner account

Run this where the MongoDB that `DB_URL` in `backend/.env` points to can be reached.

```bash
cd backend
yarn create-owner --id admin --name Admin
```

The name after `--name` is only a sample. Put your own there. Enter a password twice, and the script answers in Korean with two lines that mean this.

```
Created the root academy.
Created the owner account 'admin'.
```

| Input | Rules |
|------|------|
| `--id` | 4 to 20 English letters and numbers |
| `--name` | 2 to 20 Korean or English letters and numbers (no spaces) |
| Password | 8 to 26 characters, with at least one of the special characters `!@#$%^&*()` |

> [!TIP]
> - If you use `.env.local`, run `yarn create-owner:local ...`.
> - Where there is no terminal (a deployment script, for example), pass the password in the `OWNER_PASSWORD` environment variable. The script does not take a password as a command-line argument, so that it does not end up in your shell history.
> - If the `root` academy already exists, it is left as it is and only the account is created.

---

## 2. Sign in

1. Start the backend and the frontend, and go to `http://localhost:3030`.
2. On the screen that asks for the **Academy ID**, enter `root`.
3. Sign in with the ID and password from step 1.

If you see **Owner · Platform settings · Guide** in the sidebar, it worked.

---

## 3. If you forget the owner password

```bash
cd backend
yarn create-owner --id admin --reset-password
```

Enter a new password twice, and it is changed. If the account with that ID is not an owner, the script stops and changes nothing.

---

## 4. Check the initial setup

- [ ] `create-owner` printed its success messages
- [ ] You can enter the academy with the academy ID `root`
- [ ] You can sign in with the owner account
- [ ] You can see the **Owner** menu in the sidebar

---

## What next

| What you want to do | Document |
|------|----------|
| Get everything ready up to your first season | [Quick start for admins](../admin-guide/quick-start.md) |
| Create an academy | [Academy management](../admin-guide/academy-management.md) |
| Start working on the code | [Developer quick start](../developer-guide/quick-start.md) |
