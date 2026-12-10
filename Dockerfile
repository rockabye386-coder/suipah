FROM python:3.13-slim AS data
WORKDIR /app
COPY scripts/build_db.py scripts/
COPY data/phoible-2.0.csv.gz data/
RUN python3 scripts/build_db.py

FROM node:24-bookworm-slim
WORKDIR /app
ENV HOST=0.0.0.0 PORT=3000 NODE_ENV=production
COPY --from=data /app/data/koilloyds.sqlite data/
COPY --chown=node:node server.js package.json README.md ./
COPY --chown=node:node public/ public/
USER node
EXPOSE 3000
CMD ["node", "server.js"]
