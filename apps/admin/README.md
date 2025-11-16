# Magister Admin App

Internal admin dashboard for monitoring and approving game ingestion pipelines.

## Overview

The Admin app provides:

- **Authentication**: Simple email+password login with Convex sessions
- **Queue View**: Monitor all game editions and their ingestion status
- **Game Details**: View detailed progress, job timeline, and errors
- **Candidate Approval**: Review and approve Firecrawl-discovered sources

## Development Setup

### 1. Environment Variables

The admin app shares the root `.env.local` file. Ensure these variables are set:

```bash
# Convex deployment URL (from `npx convex dev`)
VITE_CONVEX_URL=https://your-deployment.convex.cloud

# Required for admin user management (dev environment)
ADMIN_SEED_SECRET=dev-secret-f006

# Optional: Sentry DSN for error tracking
VITE_SENTRY_DSN=your-sentry-dsn
```

### 2. Start Development Server

```bash
# From repo root
cd apps/admin
bun run dev
```

The admin app will be available at `http://localhost:3001`

### 3. Create Your First Admin User

**Important**: No default admin user exists. You must create one manually.

In the Convex dashboard or via CLI:

```bash
# Via Convex CLI (from repo root)
npx convex run adminAuth:seedAdminUser \
  --arg secret="dev-secret-f006" \
  --arg email="admin@magister.local" \
  --arg password="admin123" \
  --arg name="Admin User" \
  --arg role="admin"
```

**Dev Credentials**:

- Email: `admin@magister.local`
- Password: `admin123`

⚠️ **These credentials are for development only. Never use them in production!**

## Admin User Management

### Creating Additional Admin Users

Use the `seedAdminUser` mutation with your `ADMIN_SEED_SECRET`:

```bash
npx convex run adminAuth:seedAdminUser \
  --arg secret="your-secret" \
  --arg email="new-admin@example.com" \
  --arg password="secure-password" \
  --arg name="Admin Name" \
  --arg role="admin"
```

**Available roles**:

- `admin` - Full access
- `ops` - Operations access
- `viewer` - Read-only access

### Changing Admin Password

Use the `resetAdminPassword` mutation:

```bash
npx convex run adminAuth:resetAdminPassword \
  --arg secret="your-secret" \
  --arg email="admin@example.com" \
  --arg newPassword="new-secure-password"
```

**Note**: This will invalidate all existing sessions for that user, forcing them to log in again.

### Via Convex Dashboard

1. Navigate to your Convex dashboard
2. Go to **Functions**
3. Find and run either:
   - `adminAuth:seedAdminUser` (create user)
   - `adminAuth:resetAdminPassword` (change password)
4. Provide the required arguments as JSON

## Production Deployment

### 1. Set Production Environment Variables

In your production Convex deployment:

```bash
# Strong, unique secret for production
ADMIN_SEED_SECRET=<generate-strong-random-secret>

# Other required variables
VITE_CONVEX_URL=<production-convex-url>
```

### 2. Create Production Admin User

**Do NOT use dev credentials in production!**

```bash
npx convex run adminAuth:seedAdminUser \
  --prod \
  --arg secret="<your-production-secret>" \
  --arg email="admin@yourcompany.com" \
  --arg password="<strong-secure-password>" \
  --arg name="Production Admin" \
  --arg role="admin"
```

### 3. Security Best Practices

✅ **DO**:

- Use a cryptographically strong `ADMIN_SEED_SECRET` (32+ characters)
- Use strong, unique passwords for each admin
- Use real email addresses
- Store secrets in Convex environment variables
- Rotate `ADMIN_SEED_SECRET` after initial setup
- Review admin access regularly

❌ **DON'T**:

- Use dev credentials (`admin@magister.local`, `admin123`, `dev-secret-f006`)
- Commit secrets to version control
- Share the `ADMIN_SEED_SECRET` broadly
- Reuse passwords across environments

## Architecture

### Authentication Flow

1. User submits email+password on `/login`
2. Convex `adminLogin` mutation:
   - Verifies password using PBKDF2 (100k iterations, SHA-256)
   - Creates session with 12-hour expiration
   - Returns session token
3. Token stored in `localStorage` on client
4. Protected routes validate token via `adminGetCurrentUser` query

### Session Management

- **Duration**: 12 hours
- **Storage**: `localStorage` (client-side only)
- **Validation**: On every protected route access
- **Invalidation**: Manual logout or password reset

### Routes

```
/login               Public - Login form
/queue               Protected - Game queue table
/games/:id           Protected - Game details & approval
```

## Development Notes

### SSR Configuration

Admin routes using Convex mutations have `ssr: false` to prevent hook call errors during server-side rendering. This is intentional and matches the pattern used in the main repo.

### TypeScript Path Aliases

```json
{
  "@/*": ["src/*"],
  "#convex/*": ["../../convex/*"]
}
```

Use these aliases consistently for imports:

```typescript
import { api } from "#convex/_generated/api";
import { getSessionToken } from "@/lib/auth";
```

### Convex Integration

- **Queries**: Use `convexQuery` with TanStack Query
- **Mutations**: Use `useMutation` from `convex/react` (not TanStack Query)
- **Client**: Single `ConvexQueryClient` instance shared across providers

## Troubleshooting

### Cannot log in

1. Verify admin user exists: Check `adminUsers` table in Convex dashboard
2. Check `ADMIN_SEED_SECRET` is set correctly
3. Verify `VITE_CONVEX_URL` matches your deployment
4. Clear `localStorage` and try again

### "Could not find Convex client" error

This usually means SSR is enabled on a route using Convex mutations. Verify `ssr: false` is set on the route definition.

### Session expired immediately

Check that your system clock is correct. Sessions use timestamps for expiration.

## Related Documentation

- [F006 Design Doc](../../docs/current/F006-admin-v0/design.md)
- [F006 Completion Summary](../../docs/current/F006-admin-v0/COMPLETION_SUMMARY.md)
- [Convex Auth Implementation](../../convex/adminAuth.ts)

## Support

For questions or issues with the admin app, check the F006 documentation or contact the development team.
