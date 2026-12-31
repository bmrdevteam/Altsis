<!-- guide-source-ko: sha256-7426018072cfa447 -->
# Quick start guide

This is a short guide to getting Altsis running on your own computer in **10 minutes**. For the details of a step, see its own document.

> [!IMPORTANT]
> Have these ready before you begin.
>
> - Node.js 24 LTS, Yarn 1.22, and Git, installed
> - A connection URI for a MongoDB Atlas cluster
> - A connection URI for Redis Cloud
> - Two AWS S3 buckets and their credentials
> - A Google OAuth Client ID
>
> For the full list, see [System requirements](requirements.md).

---

## Step 1: Clone the source code (1 minute)

```bash
git clone https://github.com/bmrdevteam/Altsis.git
cd Altsis
```

---

## Step 2: Set up the backend (3 minutes)

```bash
cd backend
yarn install
```

If you do not have `nodemon`, install it with `yarn global add nodemon` or run it with `npx`. `cross-env` is already among the backend dependencies.

Create the file `backend/.env`.

```env
URL=http://localhost:3030
SERVER_PORT=8080
DB_URL=mongodb+srv://<username>:<password>@<cluster>.mongodb.net
REDIS_URL=redis://<username>:<password>@<host>:<port>
session_key=your-session-secret-key
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
saltRounds=10
s3_region=ap-northeast-2
s3_bucket=your-profile-bucket
s3_accessKeyId=YOUR_ACCESS_KEY
s3_secretAccessKey=YOUR_SECRET_KEY
s3_bucket2=your-file-bucket
s3_accessKeyId2=YOUR_ACCESS_KEY_2
s3_secretAccessKey2=YOUR_SECRET_KEY_2
ENCKEY_E=<32-byte-Base64-key>
SIGKEY_E=<64-byte-Base64-key>
ENCKEY_A=<32-byte-Base64-key>
SIGKEY_A=<64-byte-Base64-key>
ENCKEY_S=<32-byte-Base64-key>
```

> [!TIP]
> These commands make the encryption keys.
> ```bash
> node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"  # for ENCKEY
> node -e "console.log(require('crypto').randomBytes(64).toString('base64'))"  # for SIGKEY
> ```

Start the backend server.

```bash
yarn dev
```

When you see `Express server listening on port 8080`, it is working.

---

## Step 3: Set up the frontend (2 minutes)

Open a new terminal window and run this.

```bash
cd frontend
yarn install
```

Create the file `frontend/.env`.

```env
REACT_APP_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
REACT_APP_SERVER_URL=http://localhost:8080
PORT=3030
```

Start the frontend development server.

```bash
yarn start
```

`http://localhost:3030` opens in your browser by itself.

---

## Step 4: Create the owner account (1 minute)

```bash
cd backend
yarn create-owner --id admin --name Admin
```

The name after `--name` is only a sample. Put your own there. Enter a password twice, and the `root` academy and the owner account are created together. In your browser, enter the academy with the academy ID `root` and sign in. The details are in [Initial setup](initial-setup.md).

---

## Done

Congratulations. Altsis is running on your computer.

| Service | URL |
|--------|-----|
| Frontend | `http://localhost:3030` |
| Backend API | `http://localhost:8080` |

### What next

- Follow the [admin quick start](../admin-guide/quick-start.md) to get everything ready up to your first season.
- If you plan to change the code, read the [developer quick start](../developer-guide/quick-start.md).
- If you want the details of a step, see the [Installation guide](installation.md) and [Initial setup](initial-setup.md).
