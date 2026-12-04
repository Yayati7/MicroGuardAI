package com.MicroGuardAI.aianalysisservice.service;

import com.MicroGuardAI.aianalysisservice.client.GenAIClient;
import com.MicroGuardAI.aianalysisservice.dto.ArchitectureEvent;
import com.MicroGuardAI.aianalysisservice.models.AIAnalysis;
import com.MicroGuardAI.aianalysisservice.models.SourceFileDoc;
import com.MicroGuardAI.aianalysisservice.repository.AIAnalysisRepository;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import org.springframework.http.*;
import org.springframework.http.HttpMethod;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class AIService {

    private final AIAnalysisRepository repository;

    @Value("${mistral.api.key:}")
    private String apiKey;

    @Value("${mistral.base-url:https://api.mistral.ai/v1}")
    private String mistralBaseUrl;

    @Value("${userservice.url:http://localhost:8081}")
    private String userServiceUrl;

    private final RestTemplate restTemplate;
    private final GenAIClient genAI;

    @KafkaListener(topics = "ARCHITECTURE_SUBMITTED", groupId = "ai-group")
    public void consume(String message){

        String projectId = "UNKNOWN";
        String userId = "UNKNOWN";
        String architectureJson = "UNKNOWN";

        try {
            log.info("Received architecture for AI analysis");

            ArchitectureEvent event = ArchitectureEvent.parse(message);
            projectId = event.projectId();
            userId = event.userId();
            architectureJson = event.architectureJson();

            AIAnalysis analysis = new AIAnalysis();
            analysis.setProjectId(projectId);
            analysis.setUserId(userId);
            analysis.setArchitectureJson(architectureJson);
            analysis.setAnalysisMode(event.analysisMode());
            analysis.setTechStack(event.techStack());
            analysis.setSourceFiles(event.files().isEmpty() ? null : event.files());

            String response = null;

            // ── 2.0: RAG-grounded analysis through the GenAI service ──────────────
            if (event.jsonValid()) {
                try {
                    Map<String, Object> report = genAI.analyze(buildGenAiRequest(event));
                    response = String.valueOf(report.getOrDefault("textReport", ""));
                    analysis.setStructuredReport(report);
                    analysis.setRagUsed(Boolean.TRUE.equals(report.get("ragUsed")));
                    analysis.setModel((String) report.get("model"));
                    analysis.setWarnings(toStringList(report.get("warnings")));
                    analysis.setStatus("COMPLETED");
                    log.info("RAG analysis completed (ragUsed={})", analysis.getRagUsed());
                } catch (Exception e) {
                    log.warn("GenAI analysis unavailable, falling back to legacy Mistral analysis: {}", e.getMessage());
                }
            }

            // ── legacy path (unchanged prompt): used when GenAI is down or payload is not JSON ──
            if (response == null) {
                response = legacyMistralAnalysis(architectureJson);
                analysis.setStatus("FALLBACK");
                analysis.setRagUsed(false);
                analysis.setWarnings(List.of("Documentation-grounded analysis was unavailable; showing a standard AI analysis."));
            }

            analysis.setResult(response);
            analysis.setCreatedAt(LocalDateTime.now());
            repository.save(analysis);

            writeBackToUserService(projectId, response);

            log.info("AI analysis saved successfully");

        } catch (Exception e) {

            log.error("FULL AI FLOW FAILED", e);

            AIAnalysis fallback = new AIAnalysis();
            fallback.setProjectId(projectId);
            fallback.setUserId(userId);
            fallback.setArchitectureJson(architectureJson);
            fallback.setResult("AI processing failed: " + e.getMessage());
            fallback.setStatus("FAILED");
            fallback.setCreatedAt(LocalDateTime.now());

            repository.save(fallback);
        }
    }

    static Map<String, Object> buildGenAiRequest(ArchitectureEvent e) {
        Map<String, Object> req = new LinkedHashMap<>();
        req.put("projectId", e.projectId());
        req.put("architecture", e.architecture());
        req.put("analysisMode", e.analysisMode());
        if (e.techStack() != null) req.put("techStack", e.techStack());
        req.put("files", toFileMaps(e.files()));
        return req;
    }

    static List<Map<String, String>> toFileMaps(List<SourceFileDoc> files) {
        List<Map<String, String>> out = new ArrayList<>();
        if (files != null) files.forEach(f -> out.add(Map.of("name", f.getName(), "content", f.getContent())));
        return out;
    }

    @SuppressWarnings("unchecked")
    static List<String> toStringList(Object o) {
        List<String> out = new ArrayList<>();
        if (o instanceof List<?> l) l.forEach(x -> out.add(String.valueOf(x)));
        return out;
    }

    /** The original 1.0 direct Mistral call, behaviour preserved. */
    private String legacyMistralAnalysis(String architectureJson) {
        String prompt = """
        You are a senior system architect.

        Analyze this microservices architecture JSON:

        %s

        Provide:
        1. Architecture score (0-100)
        2. Scalability risks
        3. Security issues
        4. Improvements
        """.formatted(architectureJson);

        String url = mistralBaseUrl + "/chat/completions";

        Map<String, Object> request = Map.of(
                "model", "mistral-small",
                "messages", List.of(
                        Map.of("role", "user", "content", prompt)
                )
        );

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(apiKey);

        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(request, headers);

        log.info("Sending request to Mistral API");

        ResponseEntity<Map> responseEntity = restTemplate.postForEntity(url, entity, Map.class);

        Map responseMap = responseEntity.getBody();

        String response;
        try {
            List choices = (List) responseMap.get("choices");
            Map firstChoice = (Map) choices.get(0);
            Map messageObj = (Map) firstChoice.get("message");

            response = (String) messageObj.get("content");

        } catch (Exception e) {
            log.error("Error parsing Mistral response", e);
            response = "Error parsing AI response";
        }
        return response;
    }

    private void writeBackToUserService(String projectId, String response) {
        try {
            String updateUrl = userServiceUrl + "/api/projects/update-result";
            Map<String, String> updateBody = Map.of(
                    "projectId", projectId,
                    "aiResult", response
            );
            HttpHeaders updateHeaders = new HttpHeaders();
            updateHeaders.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Map<String, String>> updateEntity = new HttpEntity<>(updateBody, updateHeaders);
            restTemplate.exchange(updateUrl, HttpMethod.PUT, updateEntity, Void.class);
            log.info("AI result written back to user-service");
        } catch (Exception e) {
            log.error("Failed to write AI result back to user-service", e);
        }
    }
}
