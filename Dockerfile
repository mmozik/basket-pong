# 1) Build React frontenda
FROM node:22-alpine AS client
WORKDIR /client
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2) Build .NET backend-a
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS server
WORKDIR /backend
COPY backend/BasketPong.Api/BasketPong.Api.csproj BasketPong.Api/
COPY backend/BasketPong.Domain/BasketPong.Domain.csproj BasketPong.Domain/
RUN dotnet restore BasketPong.Api/BasketPong.Api.csproj
COPY backend/ ./
RUN dotnet publish BasketPong.Api/BasketPong.Api.csproj -c Release -o /app --no-restore

# 3) Finalni image: .NET servira API i React iz wwwroot
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=server /app ./
COPY --from=client /client/dist ./wwwroot
ENTRYPOINT ["dotnet", "BasketPong.Api.dll"]
