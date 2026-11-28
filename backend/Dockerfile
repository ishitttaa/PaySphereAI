FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /source
COPY pom.xml .
RUN mvn -B -ntp dependency:go-offline
COPY src ./src
RUN mvn -B -ntp -DskipTests package

FROM eclipse-temurin:21-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system paysphere && useradd --system --gid paysphere paysphere
WORKDIR /app
COPY --from=build /source/target/paysphere-backend-0.0.1-SNAPSHOT.jar app.jar
USER paysphere
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --start-period=45s \
    CMD curl --fail --silent "http://127.0.0.1:${SERVER_PORT:-8080}/actuator/health" || exit 1
ENTRYPOINT ["java", "-jar", "app.jar"]
