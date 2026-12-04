package com.MicroGuardAI.aianalysisservice.client;

import com.MicroGuardAI.aianalysisservice.exception.GenAIException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

/** REST client for the Python GenAI service. Never logs request bodies (they may contain user code). */
@Component
@Slf4j
public class GenAIClient {

    private static final ParameterizedTypeReference<Map<String, Object>> MAP = new ParameterizedTypeReference<>() {};

    private final RestTemplate rest;
    private final String baseUrl;
    private final String token;
    private final ObjectMapper mapper = new ObjectMapper();

    public GenAIClient(@Qualifier("genAiRestTemplate") RestTemplate rest,
                       @Value("${genai.url:http://genai-service:8000}") String baseUrl,
                       @Value("${genai.internal-token:}") String token) {
        this.rest = rest;
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.token = token;
    }

    public Map<String, Object> analyze(Map<String, Object> request) {
        return post("/api/v1/analysis/generate", request);
    }

    public Map<String, Object> remediate(Map<String, Object> request) {
        return post("/api/v1/remediation/generate", request);
    }

    private Map<String, Object> post(String path, Map<String, Object> body) {
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        if (!token.isBlank()) h.set("X-Internal-Token", token);
        try {
            ResponseEntity<Map<String, Object>> r =
                    rest.exchange(baseUrl + path, HttpMethod.POST, new HttpEntity<>(body, h), MAP);
            if (r.getBody() == null) throw new GenAIException(HttpStatus.BAD_GATEWAY, "GenAI service returned an empty response");
            return r.getBody();
        } catch (HttpStatusCodeException e) {
            String code = errorCode(e.getResponseBodyAsString());
            log.warn("GenAI call {} failed: HTTP {} {}", path, e.getStatusCode().value(), code);
            HttpStatus st = e.getStatusCode().value() == 503 ? HttpStatus.SERVICE_UNAVAILABLE
                    : e.getStatusCode().is4xxClientError() ? HttpStatus.BAD_REQUEST : HttpStatus.BAD_GATEWAY;
            throw new GenAIException(st, switch (code) {
                case "llm_not_configured" -> "The AI model is not configured on the server.";
                case "llm_unavailable" -> "The AI model is temporarily unavailable. Please try again.";
                case "llm_output_invalid" -> "The AI model returned an unusable answer. Please try again.";
                default -> "The GenAI service could not process the request.";
            });
        } catch (ResourceAccessException e) {
            log.warn("GenAI service unreachable at {}: {}", path, e.getClass().getSimpleName());
            throw new GenAIException(HttpStatus.SERVICE_UNAVAILABLE, "The GenAI service is unreachable.");
        }
    }

    private String errorCode(String body) {
        try {
            JsonNode n = mapper.readTree(body);
            JsonNode d = n.has("detail") && n.get("detail").isObject() ? n.get("detail") : n;
            return d.path("error").asText("");
        } catch (Exception e) {
            return "";
        }
    }
}
