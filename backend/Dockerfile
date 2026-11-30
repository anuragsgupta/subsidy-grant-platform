# Multi-stage build: Maven/JDK 21 builds the jar, a JRE 21 image runs it as a non-root user.
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN sh mvnw -q -B dependency:go-offline
COPY src src
RUN sh mvnw -q -B -DskipTests package && cp target/subsidy-grant-platform-*.jar /app.jar

FROM eclipse-temurin:21-jre
RUN groupadd --system app && useradd --system --gid app --home /app app \
    && mkdir -p /app/uploads && chown -R app:app /app
WORKDIR /app
COPY --from=build /app.jar app.jar
USER app
ENV STORAGE_LOCAL_DIR=/app/uploads \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
EXPOSE 8080
# All configuration (DB_URL, JWT_SECRET, ...) comes from the environment; see backend/.env.example.
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
