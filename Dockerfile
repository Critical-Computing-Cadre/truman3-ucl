# The API, and the command that brings the database up to date. See docs/guides/deploying.md.
# The base image is named by its digest as well as its tag, so the same bytes are built on every
# time. Dependabot proposes a new one when Node has an update.
FROM node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS workspace
# pnpm comes through corepack, which checks the download against this hash, as `npm ci` would.
# The version is the one in package.json's packageManager. The hash is the sha512 of its tarball on
# npm, from `npm view pnpm@<version> dist.integrity`, written in hex.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable pnpm && corepack install --global pnpm@12.16.1+sha512.091d1dee7927575661b25dab3c2ae31cafc1c54d6b71ed6a6600cf0c1cb10434a447eae14015f1b23e2e6bedeed79df94a932e2164d2832280dce3fb32f656d1
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM workspace AS web-build
COPY tsconfig.base.json tsconfig.web.json ./
COPY apps/participant apps/participant
COPY apps/admin apps/admin
COPY packages packages
RUN pnpm install --frozen-lockfile --filter "@truman3/participant..." --filter "@truman3/admin..."
RUN pnpm --filter @truman3/participant build && pnpm --filter @truman3/admin build

FROM nginx:1.29-alpine@sha256:5616878291a2eed594aee8db4dade5878cf7edcb475e59193904b198d9b830de AS web
COPY deploy/ucl/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /app/apps/participant/dist /usr/share/nginx/html
COPY --from=web-build /app/apps/admin/dist /usr/share/nginx/html/admin

FROM workspace AS install
COPY apps/api apps/api
COPY apps/cli apps/cli
COPY packages packages
COPY studies/starters studies/starters
COPY studies/examples studies/examples
# Node runs the TypeScript directly, so there's no build step. It won't run TypeScript from inside
# node_modules, which is why this keeps the workspace layout instead of using `pnpm deploy`.
RUN pnpm install --frozen-lockfile --prod --filter "@truman3/api..." --filter "@truman3/cli..."

FROM node:24.22.3-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS api
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app
COPY --from=install /app .
USER node
EXPOSE 3000
# To update the database instead, run this image with: node packages/db/src/migrate-cli.ts
# To create a team or a researcher, with no way into the database from outside: node apps/cli/src/admin.ts
CMD ["node", "apps/api/src/server.ts"]
