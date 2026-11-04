# Stage 1: Build frontend (Vite SPA)
FROM node:22-bookworm-slim AS builder
WORKDIR /app

# Install all dependencies including devDependencies required by Vite and Tailwind
COPY package.json package-lock.json ./
RUN npm ci

# Copy project source code
COPY . .

# Vite build embeds build-time VITE_* environment variables into static assets
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_GATEWAY_URL

ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL} \
    VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY} \
    VITE_GATEWAY_URL=${VITE_GATEWAY_URL}

RUN npm run build

# Stage 2: Production runner (Fullstack Node.js server)
FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production PORT=3000
WORKDIR /app

# Install only production dependencies
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Copy backend gateway server and compiled frontend dist
COPY server ./server
COPY --from=builder /app/dist ./dist

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "server/index.mjs"]
