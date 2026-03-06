<p align="center">
  <img src="docs/screens/logo.png" alt="Quasar UI" width="80" />
</p>

<h1 align="center">Quasar UI</h1>

<p align="center">
  A modern, real-time dashboard for <a href="https://pulsar.apache.org/">Apache Pulsar</a>.<br/>
  Built with Nuxt 4, Vue 3, and Tailwind CSS.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Nuxt-4-00DC82?logo=nuxt.js&logoColor=white" />
  <img src="https://img.shields.io/badge/Vue-3-4FC08D?logo=vue.js&logoColor=white" />
  <img src="https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white" />
  <img src="https://img.shields.io/badge/Pulsar-Admin_API-188FFF?logo=apache-pulsar&logoColor=white" />
</p>

---

## Screenshots

<!-- Drop your screenshots in docs/screens/ and reference them here -->
| Dashboard | Topics | Topic Detail |
|-----------|--------|--------------|
| ![Dashboard](docs/screens/dashboard.png) | ![Topics](docs/screens/topics.png) | ![Topic Detail](docs/screens/topic-detail.png) |

| Subscriptions | Functions | Command Palette |
|---------------|-----------|-----------------|
| ![Subscriptions](docs/screens/subscriptions.png) | ![Functions](docs/screens/functions.png) | ![Command Palette](docs/screens/command-palette.png) |

## Features

- **Cluster overview** - monitor brokers, load, and cluster health at a glance
- **Tenant & namespace management** - create, delete, and browse tenants and namespaces
- **Topic explorer** - live stats, message rates, throughput, storage, and backlog per topic
- **Subscription inspector** - view consumer groups, skip messages, reset cursors, manage backlog
- **Message browser** - peek and examine messages on any topic
- **Functions dashboard** - list, start, stop, restart, and delete Pulsar Functions
- **Schema registry** - browse schemas by tenant/namespace/topic
- **Command palette** - fast k9s-style navigation with `/` or `Cmd+K`
- **Auto-refresh** - configurable polling interval (default 10s) on every page
- **Real-time charts** - spark-line rate/throughput history, donut charts, bar charts
- **Dark theme** - space-themed UI with animated star field and nebula background
- **Multi-cluster** - connect to any Pulsar instance via URL + optional JWT token

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) >= 18
- A running [Apache Pulsar](https://pulsar.apache.org/) instance (standalone or cluster)

### 1. Clone and install

```bash
git clone https://github.com/andrei-borcea/quasar-ui.git
cd quasar-ui
npm install
```

### 2. Start the dev server

```bash
npm run dev
```

The app starts at **http://localhost:5005**.

### 3. Connect to Pulsar

On first load you'll see the **login screen**. Enter your Pulsar admin API URL (default `http://localhost:8080`) and an optional JWT token, then hit Connect.

> **Tip:** If you're running Pulsar standalone locally, the default URL works out of the box with no token required.

## Configuration

### Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `NUXT_PULSAR_API_URL` | `http://localhost:8080` | Pulsar admin API URL (server-side) |
| `NUXT_PUBLIC_PULSAR_API_URL` | `http://localhost:8080` | Pulsar admin API URL (client-side default) |

You can set these in a `.env` file:

```env
NUXT_PULSAR_API_URL=http://pulsar.example.com:8080
NUXT_PUBLIC_PULSAR_API_URL=http://pulsar.example.com:8080
```

### How it works

Quasar UI does **not** talk to Pulsar directly from the browser. All API calls go through a Nuxt server proxy (`/api/pulsar/*`) that forwards requests to the Pulsar admin REST API. This avoids CORS issues and keeps tokens server-side when needed.

```
Browser  -->  Nuxt Server (/api/pulsar/*)  -->  Pulsar Admin API
```

The client can override the target Pulsar URL per-request via the `x-pulsar-url` header, which is how multi-cluster support works - the connection URL is stored in localStorage and sent with each request.

## Production

### Build

```bash
npm run build
```

### Preview locally

```bash
npm run preview
```

### Deploy

Quasar UI builds as a standard Nuxt/Nitro application. It can be deployed to any Node.js hosting:

- **Node server** - run `.output/server/index.mjs` directly
- **Docker** - see [Dockerfile example](#docker)
- **Vercel / Netlify / Cloudflare** - use the appropriate [Nuxt deployment preset](https://nuxt.com/docs/getting-started/deployment)

#### Docker

```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=build /app/.output .output
ENV NUXT_PULSAR_API_URL=http://pulsar:8080
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
```

```bash
docker build -t quasar-ui .
docker run -p 3000:3000 -e NUXT_PULSAR_API_URL=http://pulsar:8080 quasar-ui
```

## Project Structure

```
quasar-ui/
├── app/
│   ├── assets/css/          # Global styles and animations
│   ├── components/shared/   # Reusable UI components
│   ├── composables/         # Vue composables (API client, auth, auto-refresh)
│   ├── layouts/             # App layouts (default sidebar, auth)
│   └── pages/               # File-based routing
│       ├── index.vue            # Dashboard overview
│       ├── login.vue            # Connection screen
│       ├── settings.vue         # Connection settings
│       ├── clusters/            # Cluster list + detail
│       ├── brokers/             # Broker list
│       ├── tenants/             # Tenant list + detail
│       ├── namespaces/          # Namespace list + detail
│       ├── topics/              # Topic list + detail (stats, messages, subs)
│       ├── functions/           # Functions list + detail
│       └── schemas/             # Schema registry
├── server/
│   ├── routes/api/pulsar/   # Proxy to Pulsar admin API
│   └── api/topics/          # Server-side message peek/examine endpoints
├── docs/screens/            # Screenshots for documentation
├── nuxt.config.ts
└── package.json
```

## Key Composables

| Composable | Purpose |
|------------|---------|
| `usePulsarApi()` | Typed client wrapping all Pulsar admin REST endpoints |
| `usePulsarAuth()` | Connection state (URL, token) persisted to localStorage |
| `useAutoRefresh()` | Configurable interval polling with pause/resume |
| `useCommandPalette()` | Global command palette state and resource search |
| `useRefreshable()` | Async data fetching with loading/refreshing states |

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `/` | Open command palette |
| `Cmd+K` / `Ctrl+K` | Open command palette |
| `Esc` | Close command palette / modals |

## Tech Stack

- **[Nuxt 4](https://nuxt.com/)** - Vue meta-framework with SSR, file-based routing, server API
- **[Vue 3](https://vuejs.org/)** - Composition API with `<script setup>`
- **[Nuxt UI](https://ui.nuxt.com/)** - Component library (buttons, modals, badges, toasts, etc.)
- **[Tailwind CSS 4](https://tailwindcss.com/)** - Utility-first styling
- **[Lucide Icons](https://lucide.dev/)** - Icon set via `@nuxt/icon`

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes (`git commit -m 'Add my feature'`)
4. Push to the branch (`git push origin feature/my-feature`)
5. Open a Pull Request

## License

[MIT](LICENSE)
