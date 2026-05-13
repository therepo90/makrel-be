FROM linuxserver/ffmpeg:8.0.1

# -----------------------------
# Zainstaluj Node.js 22 przez nvm ( przez ubuntu nie dziala i ciul)
# -----------------------------
ENV NVM_DIR=/root/.nvm
RUN curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash \
    && . "$NVM_DIR/nvm.sh" \
    && nvm install 22 \
    && nvm alias default 22 \
    && nvm use default \
    && ln -s $NVM_DIR/versions/node/v22*/bin/node /usr/local/bin/node \
    && ln -s $NVM_DIR/versions/node/v22*/bin/npm /usr/local/bin/npm \
    && ln -s $NVM_DIR/versions/node/v22*/bin/npx /usr/local/bin/npx \
    && node -v \
    && npm -v

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm install --verbose

COPY . .

RUN npm run build

EXPOSE 3000

#make dir tmp and out
RUN mkdir -p tmp && mkdir -p out
#reset entrypoint from base image
ENTRYPOINT []
CMD ["node", "dist/main.js"]
