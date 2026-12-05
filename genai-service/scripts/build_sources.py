"""Regenerates knowledge_base/sources.json (source name, canonical URL, licence per document).

URLs are the public documentation pages the files were downloaded from — references shown to users
come from this manifest, so only add a file here if its URL is real.
"""
import json
from pathlib import Path

KB = Path(__file__).resolve().parent.parent / "knowledge_base"
OWASP = ("OWASP Cheat Sheet Series", "https://cheatsheetseries.owasp.org/cheatsheets/{}.html", "CC BY-SA 4.0")
SPRING_SEC = ("Spring Security Reference", "https://docs.spring.io/spring-security/reference/servlet/{}.html", "Apache-2.0")
GATEWAY = ("Spring Cloud Gateway Reference",
           "https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webflux/{}.html", "Apache-2.0")
BOOT = ("Spring Boot Reference", "https://docs.spring.io/spring-boot/reference/{}.html", "Apache-2.0")
KAFKA = ("Spring for Apache Kafka Reference", "https://docs.spring.io/spring-kafka/reference/kafka/{}.html", "Apache-2.0")
CONFIG = ("Spring Cloud Config Reference", "https://docs.spring.io/spring-cloud-config/reference/server/{}.html", "Apache-2.0")
REDIS = ("Redis Documentation", "https://redis.io/docs/latest/operate/oss_and_stack/management/security/{}", "see redis/docs repository licence")
MS = ("microservices.io Patterns", "https://microservices.io/patterns/{}.html", "(c) Chris Richardson; attribution only, review before redistribution")

SPEC = {
    "spring-security": (SPRING_SEC, {"jwt.adoc": "oauth2/resource-server/jwt", "index.adoc": "oauth2/resource-server/index",
                                       "method-security.adoc": "authorization/method-security", "csrf.adoc": "exploits/csrf",
                                       "cors.adoc": "integrations/cors"}),
    "spring-cloud-gateway": (GATEWAY, {"requestratelimiter-factory.adoc": "gatewayfilter-factories/requestratelimiter-factory",
                                         "circuitbreaker-filter-factory.adoc": "gatewayfilter-factories/circuitbreaker-filter-factory",
                                         "retry-factory.adoc": "gatewayfilter-factories/retry-factory",
                                         "requestsize-factory.adoc": "gatewayfilter-factories/requestsize-factory",
                                         "spring-security.adoc": "spring-security", "tls-and-ssl.adoc": "tls-and-ssl"}),
    "spring-boot": (BOOT, {"endpoints.adoc": "actuator/endpoints", "ssl.adoc": "features/ssl",
                             "spring-security.adoc": "web/spring-security", "kafka.adoc": "messaging/kafka"}),
    "spring-kafka": (KAFKA, {"annotation-error-handling.adoc": "annotation-error-handling", "serdes.adoc": "serdes"}),
    "spring-cloud-config": (CONFIG, {"security.adoc": "security", "encryption-and-decryption.adoc": "encryption-and-decryption"}),
    "redis": (REDIS, {"security-overview.md": "", "acl.md": "acl/", "encryption.md": "encryption/"}),
    "microservices": (MS, {"api-gateway.txt": "apigateway", "circuit-breaker.txt": "reliability/circuit-breaker",
                             "database-per-service.txt": "data/database-per-service", "saga.txt": "data/saga",
                             "access-token.txt": "security/access-token", "service-registry.txt": "service-registry",
                             "externalized-configuration.txt": "externalized-configuration",
                             "health-check-api.txt": "observability/health-check-api",
                             "distributed-tracing.txt": "observability/distributed-tracing"}),
}

out = {}
for f in sorted((KB / "owasp").glob("*.md")):
    name = f.stem
    out[f"owasp/{f.name}"] = {"source": OWASP[0], "title": name.replace("_", " "), "url": OWASP[1].format(name), "license": OWASP[2]}
for folder, ((src, tmpl, lic), files) in SPEC.items():
    for fname, page in files.items():
        if (KB / folder / fname).exists():
            title = f"{src.replace(' Reference', '').replace(' Documentation', '')}: {Path(fname).stem.replace('-', ' ').replace('_', ' ')}"
            out[f"{folder}/{fname}"] = {"source": src, "title": title, "url": tmpl.format(page), "license": lic}
(KB / "sources.json").write_text(json.dumps(out, indent=2), encoding="utf8")
print(len(out), "documents in manifest")

