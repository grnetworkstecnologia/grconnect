FROM node:24-alpine
WORKDIR /app
COPY package.json LICENSE ./
COPY src src
COPY public public
COPY demo demo
RUN mkdir dados && chown node:node dados
ENV HOST=0.0.0.0
USER node
VOLUME /app/dados
CMD ["node","src/server.mjs"]
