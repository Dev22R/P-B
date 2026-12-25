# 1. Base OS + Node.js (slim Debian image — Prisma ke liye best hai)
FROM node:22-slim

# 2. Prisma ko Linux me OpenSSL chahiye hota hai
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# 3. Container ke andar ka main folder set karein
WORKDIR /app

# 4. Pehle sirf package files copy karein (Layer Caching ke liye)
COPY package*.json ./

# 5. Dependencies install karein
RUN npm ci

# 6. Prisma schema copy karke Linux client generate karein
COPY prisma ./prisma
RUN npx prisma generate

# 7. Ab baaki source code copy karein
COPY . .

# 8. Documentation ke liye batayein ki app port 5000 use karta hai
EXPOSE 5000

# 9. Jab container start ho to server chalayein
CMD ["npm", "start"]