FROM node:20-alpine

## Timezone 설정
RUN apk add tzdata && ln -snf /usr/share/zoneinfo/Asia/Seoul /etc/localtime

# 이미지 내에서 명령어를 실행할 디렉토리 설정
RUN mkdir -p /app
WORKDIR /app

# 의존성 설치: package.json의 packageManager(yarn@1)와 yarn.lock(v1)이 같은 Yarn classic을 가리킨다(#2179).
# --frozen-lockfile: 잠금 파일과 package.json이 어긋나면 이미지를 만들지 않는다.
COPY package.json ./
COPY yarn.lock ./
RUN yarn install --frozen-lockfile --non-interactive

COPY ./ ./

#컨테이너가 켜지자마자 실행할 명령어
CMD ["npx", "cross-env", "NODE_ENV=production", "node", "src/index.js"]
