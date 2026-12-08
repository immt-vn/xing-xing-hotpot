# Xing Xing Hotpot

## Create a staff account

From the `xing-xing-hotpot` project directory, run:

```powershell
npm run create:staff
```

The script prompts for a username, full name, role, and password. Passwords must
be at least 12 characters. The database connection must be configured in `.env`,
and the database schema must include `staff_accounts` and `staff_sessions`.