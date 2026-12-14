# Hosting on Oracle Cloud (free, in Australia, 24/7)

Everything runs on one Oracle Cloud "Always Free" server: the website and API, the Postgres database, the price-update
worker, and Caddy for https. It never sleeps, costs nothing, and redeploys itself within 10 minutes of every merge to
`main`. The database is backed up every night to `/opt/pickmemate-backups` (the last 14 are kept).

Files: `deploy/oracle/` (`docker-compose.yml`, `Caddyfile`, `setup.sh`, `update.sh`, `backup.sh`, `cloud-init.sh`).

## Setting it up

1. Sign up at https://cloud.oracle.com/free with **Australia East (Sydney)** or **Australia Southeast (Melbourne)** as
   the home region. This can't be changed later.
2. **Compute > Instances > Create instance**
   - Image: **Ubuntu 24.04**. Shape: **Ampere > VM.Standard.A1.Flex**, 2 OCPUs, 12 GB memory ("Always Free eligible").
   - SSH keys: **Generate a key pair** and download both files.
   - **Show advanced options > Management > Paste cloud-init script**: paste `deploy/oracle/cloud-init.sh` after
     changing `DOMAIN` and `SITE_PASSWORD` in it.
   - Create. If Oracle says "Out of capacity", try again later or use the other Australian region.
3. Open the web ports in Oracle's network: on the instance page click the **subnet** > **Security** (or Security
   Lists) > the default security list > **Add Ingress Rules**: source `0.0.0.0/0`, TCP, destination ports `80,443`.
4. In Cloudflare DNS, point `@` and `www` at the server's **public IP address** with **A** records, cloud grey
   ("DNS only"). About 10 minutes after the server started, https://pickmemate.com works.

`setup.sh` can also be run by hand over SSH; it asks for the address and password:

```bash
curl -fsSL https://raw.githubusercontent.com/honfolk-crypto/pick-me-mate/main/deploy/oracle/setup.sh | bash
```

## Looking after it

- Settings (password, keys) live in `/opt/pickmemate/deploy/oracle/.env`, readable only by root. After editing it, run
  `sudo pickmemate-update --force`.
- Logs: `/var/log/pickmemate-setup.log`, `/var/log/pickmemate-update.log`, and
  `sudo docker compose -f /opt/pickmemate/deploy/oracle/docker-compose.yml --env-file /opt/pickmemate/deploy/oracle/.env logs site`.
- Oracle may reclaim Always Free servers that stay almost idle for 7 days. Upgrading the account to **Pay As You Go**
  (still free within the Always Free limits) stops that.
