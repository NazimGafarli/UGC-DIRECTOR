FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY tools/render/render.mjs tools/render/runner.mjs ./tools/render/
USER node
CMD ["node", "tools/render/runner.mjs"]
