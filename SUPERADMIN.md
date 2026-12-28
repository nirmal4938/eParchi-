# Super Admin Dashboard

## Provisioning

Set environment variables before provisioning:

```text
SUPERADMIN_NAME=Platform Administrator
SUPERADMIN_EMAIL=admin@example.com
SUPERADMIN_PASSWORD=<12-to-128-character-secret>
MONGODB_URI=<existing-MongoDB-connection>
JWT_SECRET=<existing-random-secret-with-atleast-32-characters>
```

Run:

```text
npm run provision-superadmin
```

Provisioning is idempotent only in the sense that it refuses to modify or overwrite an existing email. Never run the script with an email belonging to an owner or staff account.

Do not place the password in shell history or source control. Use a deployment secret manager or a secure shell environment.

## Login

The existing login endpoint accepts the provisioned account:

- `POST /api/auth/login`
- Super Admin sessions are redirected to `/superadmin.html`.
- Owner and staff sessions continue to use `/workspace.html`.

Super Admin accounts have no `tenantId` and cannot enter normal tenant APIs.

## API namespace

All platform APIs require an authenticated Super Admin user:

- `GET /api/superadmin/auth/me`
- `POST /api/superadmin/auth/logout`
- `GET /api/superadmin/dashboard/overview`
- `GET /api/superadmin/dashboard/analytics`
- `GET /api/superadmin/tenants`
- `GET /api/superadmin/tenants/:id`
- `GET /api/superadmin/tenants/:id/users`
- `GET /api/superadmin/tenants/:id/parchis`
- `GET /api/superadmin/users`
- `GET /api/superadmin/parchis`
- `GET /api/superadmin/inventory`

Administrative APIs support bounded pagination and validated date/search filters where applicable. Password hashes and authentication secrets are never selected or returned.

## Audit and settings limitations

No `AuditLog` model or audit storage is implemented in this release. The dashboard clearly marks audit logs as unavailable.

Subscription plans, billing, usage limits, feature management, and announcements are not implemented because the current architecture has no settings model or storage. No speculative settings or billing records are created.

## Deployment

1. Preserve the existing `MONGODB_URI` and `JWT_SECRET`.
2. Deploy backend and web files together.
3. Provision exactly one controlled Super Admin account.
4. Verify normal owner/staff login and tenant APIs.
5. Verify unauthenticated and owner/staff access to `/api/superadmin/*` is rejected.
