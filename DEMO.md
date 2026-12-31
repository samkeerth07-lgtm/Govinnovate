# Read-only demo access and deployment

The demo link is `/demo`. It creates a one-hour, read-only government demo session. Demo access is disabled unless the backend is configured explicitly. A Render Blueprint is provided in [`render.yaml`](./render.yaml).

Before enabling it on a public deployment:

- Point the backend at a dedicated database containing only sanitized demo data. Demo users can read the data exposed by the app's read endpoints.
- Configure a strong, private `GOVINNOVATE_AUTH_SECRET` (at least 32 characters) and set `GOVINNOVATE_DEMO_ENABLED=true` in the backend environment.
- Serve the app and API over HTTPS, and configure the hosting provider to serve the frontend app shell for the `/demo` path.
- The Render Blueprint disables CSV-based password login. The government and pilot CSV files contain plaintext demo passwords; rotate any credentials that have been shared, and remove them from public Git history before publishing the repository.
- The new PostgreSQL database is separate from local SQLite files. Startup records are seeded from `backend/data/startups.csv`; local challenges, pilots, and other records are not copied. Only add data that has been reviewed and sanitized for public viewing.

For local PowerShell testing, set the variables in the terminal that will start the backend:

```powershell
$env:GOVINNOVATE_AUTH_SECRET = (python -c "import secrets; print(secrets.token_urlsafe(48))")
$env:GOVINNOVATE_DEMO_ENABLED = "true"
npm run dev
```

Anyone with the link can access the demo. The backend rejects write requests made with a demo token; frontend controls alone are not used as an authorization boundary.

## Deploying with Render

1. Make sure the project is in a GitHub repository with `render.yaml` at the repository root. This workspace copy is not connected to a Git repository, so commit or upload the deployment files to the repository you connect.
2. In Render, create a Blueprint from that repository and review the proposed services and current pricing before applying it. The Blueprint creates a web API, a static frontend, and a separate managed PostgreSQL database; no database plan is hard-coded.
3. Configure a strong private `GOVINNOVATE_AUTH_SECRET` in the backend service if Render does not generate it from the Blueprint. Do not use or upload a local `.env` file.
4. Wait for both services to deploy. The frontend build gets the API hostname from the backend service; the API CORS allowlist gets the frontend hostname.
5. Open the Render frontend URL with `/demo` appended, for example `https://your-frontend.onrender.com/demo`.

The demo database must contain only approved sample data. The local SQLite database is deliberately not imported during deployment.
