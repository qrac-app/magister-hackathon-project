# Magister Monorepo

A Bun monorepo containing two Next.js applications: `admin` and `web`.

## Structure

```
magister/
├── apps/
│   ├── admin/     # Admin dashboard (port 3001)
│   └── web/       # Main web app (port 3000)
├── convex/        # Shared Convex backend (schema, functions)
├── package.json   # Root workspace configuration
└── bunfig.toml    # Bun configuration
```

## Getting Started

### Install Dependencies

```bash
bun install
```

### Development

Run both apps in development mode:

```bash
bun run dev
```

Run individual apps:

```bash
# Run admin app only
bun run dev:admin

# Run web app only
bun run dev:web
```

### Build

Build all apps:

```bash
bun run build
```

Build individual apps:

```bash
bun run build:admin
bun run build:web
```

### Production

Start production servers:

```bash
bun run start
```

Or individually:

```bash
bun run start:admin  # Runs on port 3001
bun run start:web    # Runs on port 3000
```

## Ports

- **Web**: http://localhost:3000
- **Admin**: http://localhost:3001

## Tech Stack

- **Runtime**: Bun
- **Framework**: Next.js 14
- **Language**: TypeScript
- **Package Manager**: Bun


