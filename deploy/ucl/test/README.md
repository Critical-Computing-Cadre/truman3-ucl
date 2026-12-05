# The test machine

While the study materials, simulations and testing are worked out, this study runs on a test machine on
Truman's staging AWS account, at https://ucl-test.truman-research.org, with made-up posts only. No
real participant takes part there. When the study is ready, the same stack moves to UCL's AWS account,
as [deploy/ucl/README.md](../README.md) says, with UCL's database and storage in place of the ones here.

| | |
|---|---|
| Machine | One EC2 `t3.large` (2 CPUs, 8 GB) in London, `eu-west-2`, Ubuntu 24.04, named `truman3-ucl-test` |
| Reached | HTTPS on 443, from Caddy, which gets its own certificate. Port 80 only redirects. No SSH: sign in with AWS Systems Manager |
| Runs | `compose.ucl.yaml` with `compose.test.yaml`: Truman, the classifier, Postgres and storage, each keeping its data in a Docker volume |
| Passwords | Made on the machine by `setup.sh`, in `/opt/truman3-ucl/.env.ucl`, and nowhere else |

## Files

- `setup.sh` installs Docker and Caddy, clones this repository to `/opt/truman3-ucl`, makes the passwords, and starts everything. Run once as root with `UCL_TEST_HOST` set.
- `compose.test.yaml` adds a database and storage that keep their data.
- `database-owner.sh` makes the database owner when the database is first made.
- `Caddyfile` serves the site over HTTPS, and study media read-only, without logging anything.

## Working on it

```sh
aws ssm start-session --profile truman --region eu-west-2 --target <instance id>
sudo -i
cd /opt/truman3-ucl
alias ucl='docker compose --env-file .env.ucl -f compose.ucl.yaml -f deploy/ucl/test/compose.test.yaml'
ucl ps
git pull && ucl up -d --build --wait     # after a change to this repository
```

The study with the real survey links is imported from a copy on the machine, never committed:

```sh
ucl run --rm --no-deps -v /root/study:/study:ro api node apps/cli/src/main.ts import /study
ucl exec api node apps/cli/src/main.ts launch <slug>
```
