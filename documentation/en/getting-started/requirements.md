<!-- guide-source-ko: sha256-6bae9aed11b9e1af -->
# System requirements

Here is what you need to install and run Altsis: the software, the outside services, and the operating system.

---

## Software

### Runtime and package manager

| Software | Minimum version | Recommended version | Notes |
|-----------|----------|----------|------|
| **Node.js** | 24.x LTS | 24.x LTS | [Official download](https://nodejs.org/) |
| **Yarn** | 1.22.x | 1.22.22 (`packageManager` in `backend/package.json`) | Yarn classic. `corepack enable` or `npm install -g yarn` |
| **Git** | 2.x | Latest version | For cloning the source code |

> [!IMPORTANT]
> Use Node.js **24 LTS**. The backend and frontend dependencies are locked by `yarn.lock` (Yarn classic) alone. Do not use `npm install` or `npm ci`. Install with `yarn install --frozen-lockfile` (no npm lock file is kept in the repository).

### Global npm packages

The backend development server needs these packages, and they have to be installed globally.

| Package | What it is for |
|--------|------|
| **cross-env** | Sets environment variables the same way on every platform |
| **nodemon** | Restarts the server by itself when a file changes |

---

## Outside services

Altsis relies on the cloud services below. Get an account and credentials for each one before you begin.

### Databases

| Service | What it is for | What you need |
|--------|------|----------|
| **MongoDB Atlas** | Main database | Connection URI (`mongodb+srv://...`) |
| **Redis Cloud** | Session store | Connection URI (`redis://...`) |

> [!TIP]
> MongoDB Atlas and Redis Cloud both have a free tier. It is enough for development and for running a small site.
>
> - Free MongoDB Atlas cluster: [atlas.mongodb.com](https://www.mongodb.com/atlas)
> - Free Redis Cloud plan: [redis.com/cloud](https://redis.com/cloud/)

### AWS services

| Service | What it is for | What you need |
|--------|------|----------|
| **S3** (bucket 1) | Storing profile photos | Region, bucket name, Access Key, Secret Key |
| **S3** (bucket 2) | Storing files and logs | Bucket name, Access Key, Secret Key |
| **EC2** | Hosting the server (production) | Instance |
| **CloudFront** | CDN (production) | Distribution domain |
| **Route 53** | Managing DNS (production) | Hosted zone |
| **ACM** | SSL certificate (production) | Certificate ARN |
| **ALB** | Load balancer (production) | Target group |

> [!TIP]
> For local development, **only S3 is required**. You need EC2, CloudFront, Route 53, ACM, and ALB only when you deploy to production.

### Google Cloud

| Service | What it is for | What you need |
|--------|------|----------|
| **OAuth Client ID** | Google social sign-in | Client ID |

Create an OAuth 2.0 client ID in the Google Cloud Console.

1. Go to the [Google Cloud Console](https://console.cloud.google.com/)
2. Open **APIs & Services** > **Credentials**
3. Create an **OAuth 2.0 Client ID**
4. Add the frontend URL to the authorized JavaScript origins (for example, `http://localhost:3030`)

---

## Operating systems

Altsis runs on these operating systems.

| Operating system | Support | Notes |
|---------|----------|------|
| **macOS** | Supported | 12 (Monterey) or later recommended |
| **Windows** | Supported | Windows 10 or later recommended |
| **Linux** | Supported | Ubuntu 20.04 LTS or later recommended |

> [!TIP]
> For development, we recommend macOS or Linux. On Windows, WSL2 (Windows Subsystem for Linux) gives you a steadier place to work.

---

## Browsers

The Altsis client works in the latest version of these browsers.

| Browser | Minimum version |
|---------|----------|
| Chrome | Latest version |
| Firefox | Latest version |
| Safari | Latest version |

---

## Network

| Item | Description |
|------|------|
| Internet connection | Needed to reach MongoDB Atlas, Redis Cloud, and AWS S3 |
| Open ports | Backend default port `8080`, frontend default port `3030` |

---

## Checklist

Go through this list before you start to install.

- [ ] Node.js LTS is installed (check with `node -v`)
- [ ] Yarn is installed (check with `yarn -v`)
- [ ] Git is installed (check with `git --version`)
- [ ] You have created a MongoDB Atlas cluster and have its connection URI
- [ ] You have created a Redis Cloud instance and have its connection URI
- [ ] You have created two AWS S3 buckets and have their credentials
- [ ] You have created a Google OAuth Client ID

When every item is checked, go on to the [Installation guide](installation.md).
