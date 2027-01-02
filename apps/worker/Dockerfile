FROM node:24.20.0-alpine AS build
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@10.18.3 --activate

COPY pnpm-lock.yaml package.json pnpm-workspace.yaml ./

COPY packages ./packages
COPY apps/worker ./apps/worker

#RUN pnpm install
RUN pnpm install --frozen-lockfile

WORKDIR /repo/apps/worker
ENV NITRO_PRESET=node-server
RUN pnpm run build

# Nodemailer loads transport/composer files dynamically. Copy the complete locked
# package into Nitro's traced location rather than relying on a versioned path.
RUN node -e 'const fs = require("node:fs"); fs.cpSync(fs.realpathSync("node_modules/nodemailer"), fs.realpathSync(".output/server/node_modules/nodemailer"), { recursive: true });'

FROM node:24.20.0-alpine
WORKDIR /app

RUN apk add --no-cache postgresql-client bash
COPY db/init/db-bootstrap.sh /scripts/db-bootstrap.sh
COPY db/init/migrations /scripts/migrations
RUN chmod +x /scripts/db-bootstrap.sh

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3001

# Nitro traces production dependencies from the frozen build installation.
# Do not resolve a second, unlocked dependency tree in the runtime image.
COPY --from=build /repo/apps/worker/.output ./.output

EXPOSE 3001
CMD ["node", ".output/server/index.mjs"]
