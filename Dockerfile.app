FROM node:22-alpine

WORKDIR /app

COPY demo-app/ ./demo-app/

EXPOSE 3100

HEALTHCHECK --interval=5s --timeout=3s --start-period=5s --retries=10 \
  CMD node -e "fetch('http://127.0.0.1:3100/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "demo-app/server.mjs"]
