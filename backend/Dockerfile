# --- Etapa de construcción ---
FROM node:lts-alpine AS builder

# Instalar pnpm globalmente
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copiar archivos de dependencias
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./

# Instalar todas las dependencias (incluyendo devDependencies para compilar)
RUN pnpm install --frozen-lockfile

# Copiar el código fuente
COPY . .

# Compilar TypeScript (asumiendo que tienes un script "build" en el package.json)
RUN pnpm run build

# --- Etapa de producción ---
FROM node:lts-alpine AS runner

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copiar archivos de dependencias
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./

# Instalar solo las dependencias de producción
RUN pnpm install --prod --frozen-lockfile

# Copiar el código compilado desde la etapa anterior
COPY --from=builder /app/dist ./dist

# Exponer el puerto del backend (ej. 3030)
EXPOSE 3080

# Comando para ejecutar la aplicación
CMD ["pnpm", "run", "start"]