<!-- guide-source-ko: sha256-43e406a4a142ccb0 -->
# Installation guide

This guide takes you step by step through installing and running Altsis on your own computer. Check the [System requirements](requirements.md) first.

---

## Contents

1. [Clone the source code](#1-clone-the-source-code)
2. [Set up the backend](#2-set-up-the-backend)
3. [Set up the frontend](#3-set-up-the-frontend)
4. [Check that it runs](#4-check-that-it-runs)
5. [Troubleshooting](#5-troubleshooting)

---

## 1. Clone the source code

Clone the Altsis repository from GitHub.

```bash
git clone https://github.com/bmrdevteam/Altsis.git
cd Altsis
```

When the clone is done, you will see these directories.

```
Altsis/
├── backend/          # Express.js backend server
├── frontend/         # React frontend client
├── documentation/    # Project documents
└── ...
```

---

## 2. Set up the backend

### 2.1 Install the dependencies

Go to the backend directory and install its dependencies.

```bash
cd backend
yarn install
```

### 2.2 Install the global package

The development server needs `cross-env` and `nodemon`. `cross-env` comes with the backend dependencies. `nodemon` is not in the backend `package.json`, so install it globally or use `npx nodemon`.

```bash
yarn global add nodemon
```

If `yarn dev` cannot find `nodemon`, check the global install above.

### 2.3 Create the environment variable file

Create a `.env` file in the backend root directory (`backend/`).

```bash
touch .env
```

> [!IMPORTANT]
> The `.env` file holds sensitive information. Never commit it to Git. It is already listed in `.gitignore`.

Write the lines below in the `.env` file. Give each variable the value that fits your own environment.

```env
# ──────────────────────────────────────────────
# Basic server settings
# ──────────────────────────────────────────────

# Frontend URL (the origin CORS allows)
# In development, enter the address of the frontend development server.
URL=http://localhost:3030

# Backend server port
SERVER_PORT=8080

# ──────────────────────────────────────────────
# Databases
# ──────────────────────────────────────────────

# MongoDB Atlas connection URI
# Copy it from MongoDB Atlas > Cluster > Connect > Drivers.
# Replace <password> with the real password of the database user.
DB_URL=mongodb+srv://<username>:<password>@<cluster>.mongodb.net

# Redis Cloud connection URI
# Copy it from Redis Cloud > Database > Connect.
REDIS_URL=redis://<username>:<password>@<host>:<port>

# ──────────────────────────────────────────────
# Sessions and authentication
# ──────────────────────────────────────────────

# Session secret (for mongoose-encryption)
# Enter any long string. In production, use a random value that is long enough.
session_key=your-session-secret-key-here

# Google OAuth Client ID
# Create it in Google Cloud Console > APIs & Services > Credentials.
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com

# Google Calendar connection for Alter (optional)
# In the same OAuth client, register the address below under "Authorized redirect URIs", and on the consent screen
# add the scope https://www.googleapis.com/auth/calendar.events. Connection tokens are encrypted with ENCKEY_S, or, if it is missing, with a key derived from session_key.
# GOOGLE_CLIENT_SECRET=your-google-client-secret
# GOOGLE_CALENDAR_REDIRECT_URI=https://your-backend.example.com/api/ai/alter/connections/google/callback

# Google Drive connection for Alter (optional, reads only the files the user picks)
# On top of the connection settings above, add the scope https://www.googleapis.com/auth/drive.file on the consent screen,
# and turn on the Google Picker API and the Google Drive API. The file picker uses a browser API key and the project number.
# GOOGLE_PICKER_API_KEY=your-browser-api-key
# GOOGLE_CLOUD_PROJECT_NUMBER=123456789012

# ──────────────────────────────────────────────
# Web Push (VAPID): lock screen notifications (opt-in)
# ──────────────────────────────────────────────
# Create the keys: npx web-push generate-vapid-keys
# If these are not set, only in-app notifications work and Web Push is off.
VAPID_PUBLIC_KEY=your-vapid-public-key
VAPID_PRIVATE_KEY=your-vapid-private-key
VAPID_SUBJECT=mailto:admin@example.com

# ──────────────────────────────────────────────
# Academy email notifications (optional)
# ──────────────────────────────────────────────
# You set the mail server on the screen, not in environment variables. Set it up in this order.
# 1) The owner turns on “Email notifications” in the academy's “On and off” (and can register a default mail server in “Platform settings”)
# 2) The academy admin chooses the mail server and the types of mail at /admin/email
# 3) Users receive mail by default. They can turn it off in Settings > Notifications
# Do not commit the SMTP password to the repository.

# Password hashing rounds (bcrypt salt rounds)
# A higher value is more secure but takes longer to process.
# Development: 10 recommended / Production: 12 or higher recommended
saltRounds=10

# ──────────────────────────────────────────────
# AWS S3 - profile photo bucket
# ──────────────────────────────────────────────

# S3 region (for example, ap-northeast-2 = Seoul)
s3_region=ap-northeast-2

# Name of the S3 bucket for profile photos
s3_bucket=your-profile-bucket-name

# IAM Access Key for the profile photo bucket
s3_accessKeyId=YOUR_S3_PROFILE_ACCESS_KEY

# IAM Secret Key for the profile photo bucket
s3_secretAccessKey=YOUR_S3_PROFILE_SECRET_KEY

# ──────────────────────────────────────────────
# AWS S3 - file bucket
# ──────────────────────────────────────────────

# Name of the S3 bucket for other files
s3_bucket2=your-file-bucket-name
s3_bucket3=your-log-bucket-name

# IAM Access Key for the file bucket
s3_accessKeyId2=YOUR_S3_FILE_ACCESS_KEY

# IAM Secret Key for the file bucket
s3_secretAccessKey2=YOUR_S3_FILE_SECRET_KEY

# ──────────────────────────────────────────────
# Data encryption keys
# ──────────────────────────────────────────────

# Encryption keys for course evaluations (for mongoose-encryption)
# ENCKEY_E: a 32-byte string encoded in Base64
# SIGKEY_E: a 64-byte string encoded in Base64
ENCKEY_E=your-32byte-base64-enrollment-encryption-key
SIGKEY_E=your-64byte-base64-enrollment-signing-key

# Encryption keys for student records (Archive) (for mongoose-encryption)
# ENCKEY_A: a 32-byte string encoded in Base64
# SIGKEY_A: a 64-byte string encoded in Base64
ENCKEY_A=your-32byte-base64-archive-encryption-key
SIGKEY_A=your-64byte-base64-archive-signing-key

# Encryption key for academy secrets (AI API key, SMTP password) (recommended)
# ENCKEY_S: a 32-byte string encoded in Base64. Without it, secrets are stored as plain text.
# Encrypt plain text values that are already stored by running `node scripts/encryptAcademySecrets.js --apply` once.
ENCKEY_S=your-32byte-base64-academy-secret-key
```

#### The environment variables in detail

This table shows what each environment variable does and what it looks like.

| Variable | Description | Format or example | Required |
|--------|------|----------|:----:|
| `URL` | Frontend URL that CORS allows | `http://localhost:3030` | Yes |
| `SERVER_PORT` | Backend server port number | `8080` | Yes |
| `DB_URL` | MongoDB Atlas connection URI | `mongodb+srv://user:pass@cluster.mongodb.net` | Yes |
| `REDIS_URL` | Redis Cloud connection URI | `redis://user:pass@host:port` | Yes |
| `session_key` | Secret key for encrypting sessions | Any string | Yes |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | `xxxx.apps.googleusercontent.com` | Yes |
| `saltRounds` | Number of bcrypt hashing rounds | `10` | Yes |
| `s3_region` | AWS S3 region | `ap-northeast-2` | Yes |
| `s3_bucket` | Name of the S3 bucket for profile photos | Bucket name | Yes |
| `s3_accessKeyId` | Access Key for the profile bucket | AWS IAM Access Key | Yes |
| `s3_secretAccessKey` | Secret Key for the profile bucket | AWS IAM Secret Key | Yes |
| `s3_bucket2` | Name of the S3 bucket for files | Bucket name | Yes |
| `s3_bucket3` | Name of the S3 bucket for deployed server logs. `altsis-logs` if left empty | Bucket name | No |
| `s3_accessKeyId2` | Access Key for the file bucket | AWS IAM Access Key | Yes |
| `s3_secretAccessKey2` | Secret Key for the file bucket | AWS IAM Secret Key | Yes |
| `ENCKEY_E` | Encryption key for course evaluations | 32-byte Base64 string | Yes |
| `SIGKEY_E` | Signing key for course evaluations | 64-byte Base64 string | Yes |
| `ENCKEY_A` | Encryption key for student records | 32-byte Base64 string | Yes |
| `SIGKEY_A` | Signing key for student records | 64-byte Base64 string | Yes |
| `ENCKEY_S` | Encryption key for the academy's AI key, SMTP password, Google connections, and external MCP tokens (without it, Google connections use a key derived from `session_key`) | 32-byte Base64 string | Recommended |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret for Alter's Google Calendar connection | Issued in the Google Cloud Console | Optional |
| `GOOGLE_CALENDAR_REDIRECT_URI` | Backend address that Google sends people back to (shared by Calendar and Drive). Register the same value in the OAuth client | `https://api.example.com/api/ai/alter/connections/google/callback` | Optional |
| `GOOGLE_PICKER_API_KEY` | Browser API key for the window where people pick Google Drive files for Alter (we recommend that you restrict it by HTTP referrer) | Issued in the Google Cloud Console | Optional |
| `GOOGLE_CLOUD_PROJECT_NUMBER` | App id for the file picker (the Google Cloud project number) | `123456789012` | Optional |

> [!TIP]
> - The values for Alter's Google connection (client ID and secret, file picker API key, project number) and the Pixabay key for finding pictures (`PIXABAY_API_KEY`) can also be entered after installation in **Owner › Keys**. Values saved there come before the environment variables. Google sign-in always uses `GOOGLE_CLIENT_ID`.
> - On an EC2 server with an IAM role attached, leave the S3 Access Keys and Secret Keys empty. The server signs in with the role.

#### How to make the encryption keys

Make an `ENCKEY` or a `SIGKEY` with these Node.js commands.

```bash
# Make a 32-byte encryption key (for ENCKEY)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# Make a 64-byte signing key (for SIGKEY)
node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"
```

> [!WARNING]
> If you change an encryption key after you have set it, data that is already encrypted can no longer be decrypted. Be sure to back up the keys somewhere safe.

### 2.4 Start the backend server

```bash
yarn dev
```

When it starts properly, the terminal shows messages like these.

```
✅ NODE_ENV is development
✅ Express server listening on port 8080
```

> [!TIP]
> If you run `yarn local` instead of `yarn dev`, the environment variables are loaded from the `.env.local` file. When you need settings only for your own computer, create a separate `.env.local` file and use that.

---

## 3. Set up the frontend

### 3.1 Install the dependencies

Go to the frontend directory and install its dependencies.

```bash
cd frontend
yarn install
```

### 3.2 Create the environment variable file

Create a `.env` file in the frontend root directory (`frontend/`).

```bash
touch .env
```

Write the lines below in the `.env` file.

```env
# Google OAuth Client ID (the same value as the backend)
REACT_APP_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com

# Backend server URL
REACT_APP_SERVER_URL=http://localhost:8080

# Frontend development server port
PORT=3030
```

#### The frontend environment variables in detail

| Variable | Description | Format or example | Required |
|--------|------|----------|:----:|
| `REACT_APP_GOOGLE_CLIENT_ID` | Google OAuth client ID | The same value as `GOOGLE_CLIENT_ID` in the backend | Yes |
| `REACT_APP_SERVER_URL` | Backend API server URL | `http://localhost:8080` | Yes |
| `PORT` | Frontend development server port | `3030` | Yes |

> [!IMPORTANT]
> Check that the two files point to each other correctly: `REACT_APP_SERVER_URL` with `URL` in the backend `.env`, and `PORT` with the port in the backend `URL`.
>
> - `URL` in the backend `.env` = `http://localhost:3030` (the frontend address)
> - `REACT_APP_SERVER_URL` in the frontend `.env` = `http://localhost:8080` (the backend address)

### 3.3 Start the frontend development server

```bash
yarn start
```

When it starts properly, your browser opens by itself and you see the Altsis client at `http://localhost:3030`.

---

## 4. Check that it runs

With both the backend and the frontend running, check these.

| What to check | How | What you should see |
|-----------|------|----------|
| Backend server | Look at the terminal log | `Express server listening on port 8080` |
| Frontend server | Go to `http://localhost:3030` in your browser | The Altsis sign-in screen |
| API connection | Look at the Network tab in your browser's developer tools | No CORS errors |

> [!TIP]
> To run both servers at the same time, open two terminal windows and start one server in the `backend/` directory and the other in `frontend/`.

---

## 5. Troubleshooting

### The `cross-env` or `nodemon` command is not found

This happens when global packages are not on your PATH.

```bash
# Find where Yarn keeps global binaries
yarn global bin

# Add that location to PATH (for bash)
export PATH="$(yarn global bin):$PATH"
```

### MongoDB does not connect

```
MongoServerError: bad auth : Authentication failed.
```

- Check the user name and password in `DB_URL`.
- In MongoDB Atlas > Network Access, check that your current IP address is on the allow list.
- If the password has special characters, it needs URL encoding (for example, `@` -> `%40`).

### Redis does not connect

```
Error: connect ECONNREFUSED
```

- Check the host, port, and password in `REDIS_URL`.
- Check that your Redis Cloud instance is active.

### CORS errors

```
Access to XMLHttpRequest has been blocked by CORS policy
```

- Check that `URL` in the backend `.env` matches the frontend server address (`http://localhost:3030`) exactly.
- There must be no slash (`/`) at the end.

### A port is already in use

If another program is using the port, change the port number in the `.env` file.

```bash
# See whether a port is in use (macOS/Linux)
lsof -i :8080
lsof -i :3030
```

---

## What next

Once everything is installed, go on to [Initial setup](initial-setup.md) and create your first academy and admin account.
