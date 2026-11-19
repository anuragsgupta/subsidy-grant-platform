#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
BACKEND_DIR="$SCRIPT_DIR/backend"
ENV_FILE="$BACKEND_DIR/.env"

# Use Java 21 for this Spring Boot project.
if [[ -z "${JAVA_HOME:-}" ]]; then
  for candidate in \
    /usr/lib/jvm/java-21-openjdk \
    /usr/lib/jvm/jdk-21 \
    /Library/Java/JavaVirtualMachines/jdk-21*.jdk/Contents/Home \
    "$HOME/.sdkman/candidates/java/current"; do
    if [[ -d "$candidate" && -x "$candidate/bin/java" && -x "$candidate/bin/javac" ]]; then
      export JAVA_HOME="$candidate"
      break
    fi
  done
fi

if [[ -z "${JAVA_HOME:-}" || ! -x "$JAVA_HOME/bin/java" || ! -x "$JAVA_HOME/bin/javac" ]]; then
  echo "Java 21 was not found. Install JDK 21 and set JAVA_HOME." >&2
  exit 1
fi

export PATH="$JAVA_HOME/bin:$PATH"

JAVA_VERSION=$("$JAVA_HOME/bin/java" -version 2>&1 | head -n 1)
if [[ "$JAVA_VERSION" != *"21."* ]]; then
  echo "Expected Java 21, but found: $JAVA_VERSION" >&2
  echo "Set JAVA_HOME to a JDK 21 installation." >&2
  exit 1
fi

if [[ -f "$ENV_FILE" ]]; then
  while IFS='=' read -r key value; do
    key="${key%$'\r'}"
    value="${value%$'\r'}"
    key="${key//[[:space:]]/}"
    [[ -z "$key" || "$key" == \#* ]] && continue
    export "$key=$value"
  done < "$ENV_FILE"
else
  echo "Missing $ENV_FILE" >&2
  echo "Copy backend/.env.example to backend/.env and fill in the values." >&2
  exit 1
fi

required_vars=(
  DB_URL
  DB_USERNAME
  DB_PASSWORD
  JWT_SECRET
  PII_ENCRYPTION_KEY
  NATIONAL_ID_HASH_KEY
  CORS_ALLOWED_ORIGINS
)

missing_vars=()
for variable in "${required_vars[@]}"; do
  if [[ -z "${!variable:-}" ]]; then
    missing_vars+=("$variable")
  fi
done

if (( ${#missing_vars[@]} > 0)); then
  echo "Missing required environment values in backend/.env:" >&2
  printf '  - %s\n' "${missing_vars[@]}" >&2
  exit 1
fi

cd "$BACKEND_DIR"

# echo "Starting backend with $JAVA_VERSION"
# echo "API: http://localhost:8080/api/v1"
# echo "Swagger: http://localhost:8080/swagger-ui/index.html"

# echo ""
# exec ./mvnw spring-boot:run
./mvnw -q -Dtest='EligibilityEvaluatorTest,RiskTierPolicyTest,ApplicationStatusTransitionValidatorTest' test
./mvnw -q -DskipTests package
./mvnw -q test