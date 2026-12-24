# YIDO API - Multi-stage Docker build
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY src/InvitationPlatform.Domain/*.csproj src/InvitationPlatform.Domain/
COPY src/InvitationPlatform.Application/*.csproj src/InvitationPlatform.Application/
COPY src/InvitationPlatform.Infrastructure/*.csproj src/InvitationPlatform.Infrastructure/
COPY src/InvitationPlatform.Api/*.csproj src/InvitationPlatform.Api/

RUN dotnet restore src/InvitationPlatform.Api/InvitationPlatform.Api.csproj

COPY src/InvitationPlatform.Domain/ src/InvitationPlatform.Domain/
COPY src/InvitationPlatform.Application/ src/InvitationPlatform.Application/
COPY src/InvitationPlatform.Infrastructure/ src/InvitationPlatform.Infrastructure/
COPY src/InvitationPlatform.Api/ src/InvitationPlatform.Api/

RUN dotnet publish src/InvitationPlatform.Api/InvitationPlatform.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
EXPOSE 8080

# The .NET image has a non-root user ready (its id is in APP_UID); it has no adduser command.
COPY --from=build --chown=$APP_UID:$APP_UID /app/publish .
USER $APP_UID

ENV ASPNETCORE_URLS=http://+:8080

ENTRYPOINT ["dotnet", "InvitationPlatform.Api.dll"]
