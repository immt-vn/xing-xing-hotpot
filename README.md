# Xing Xing Hotpot

## Create a staff account

From the `xing-xing-hotpot` project directory, run:

```powershell
npm run create:staff
```

The script prompts for a username, full name, role, and password. Passwords must
be at least 12 characters. The database connection must be configured in `.env`,
and the database schema must include `staff_accounts` and `staff_sessions`.

## Initialize the database

Create the target database first, then select it as the active schema in your
MySQL client before running `database/schema.sql` and `database/seed.sql`.

For a local database, create it with:

```sql
CREATE DATABASE xing_xing_hotpot
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

The schema and seed scripts only create tables and seed data in the currently
selected database.

On startup the server creates the reservations table if it is missing.
If your database user cannot create tables, apply
`database/add-reservations.sql` once with a database account that can.
Startup also adds the completion column to existing reservations tables.
If the database user cannot alter tables, apply
`database/add-reservation-completion.sql` once to an existing table that lacks
the column.

## Deploy with Render and Filess

Use Filess for MySQL and Render for the Express app:

1. Create a MySQL database in the [Filess panel](https://panel.filess.io/).
   Copy its host, port, database name, username, and password. Filess Free
   currently allows 10 MB and 5 simultaneous connections per database.
2. Connect MySQL Workbench to Filess using **Standard TCP/IP** and the
   connection details from the panel. In Workbench's SSL settings, choose
   **Require** (or configure the CA certificate if Filess provides one). Select
   the Filess database as the default schema, then execute
   `database/schema.sql` followed by `database/seed.sql` once. These scripts use
   the selected schema and do not try to create a database, which shared
   database accounts may not be permitted to do.
3. In Render, create a **Web Service** from the `immt-vn/xing-xing-hotpot`
   GitHub repository and deploy the `main` branch. Use build command `npm ci`,
   start command `npm start`, and health-check path `/api/health`.
4. Add these environment variables to the Render service, using the values
   shown by Filess:

   ```text
   NODE_ENV=production
   DB_HOST=<Filess-host>
   DB_PORT=<Filess-port>
   DB_USER=<Filess-username>
   DB_PASSWORD=<Filess-password>
   DB_NAME=<Filess-database-name>
   DB_CONNECTION_LIMIT=2
   DB_SSL=true
   TABLE_ACCESS_SECRET=<generate-a-unique-64-character-hex-secret>
   RESTAURANT_BASE_URL=https://<your-render-service>.onrender.com
   ```

   Generate the table-access secret locally with
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
   and enter it directly in Render. The two-connection pool leaves room for
   Workbench and for another app instance during a deployment. Render provides
   `PORT`; do not set it manually. After the first deploy, set
   `RESTAURANT_BASE_URL` to the exact HTTPS URL Render assigned to the service.
   The connection limit applies across all app instances and database clients.
   If a deploy still hits Filess's five-connection limit, disconnect MySQL
   Workbench and stop local app processes that use the same database, then retry.

Keep production credentials in provider environment variables, not in `.env`
files committed to GitHub. Render's Free web services may sleep when idle, and
Filess Free is intended for small projects with limited storage and connection
capacity; check the providers' current plan details before relying on them for
production traffic.
