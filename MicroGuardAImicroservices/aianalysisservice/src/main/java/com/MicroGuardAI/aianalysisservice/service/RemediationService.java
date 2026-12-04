package com.MicroGuardAI.aianalysisservice.service;

import com.MicroGuardAI.aianalysisservice.client.GenAIClient;
import com.MicroGuardAI.aianalysisservice.exception.GenAIException;
import com.MicroGuardAI.aianalysisservice.models.AIAnalysis;
import com.MicroGuardAI.aianalysisservice.models.RemediationFix;
import com.MicroGuardAI.aianalysisservice.repository.AIAnalysisRepository;
import com.MicroGuardAI.aianalysisservice.repository.RemediationFixRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Orchestrates "Generate Fix": ownership check → find the risk in the stored report → call GenAI →
 * persist the proposal. The proposal is data only; nothing here executes or applies code.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class RemediationService {

    private final AIAnalysisRepository analyses;
    private final RemediationFixRepository fixes;
    private final GenAIClient genAI;

    @Value("${remediation.max-per-hour:10}")
    private int maxPerHour;

    /** Latest analysis owned by the user that has a structured (RAG) report. */
    public AIAnalysis latestStructured(String projectId, String userId) {
        return analyses.findByProjectIdAndUserIdOrderByCreatedAtDesc(projectId, userId).stream()
                .filter(a -> a.getStructuredReport() != null)
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No structured analysis found for this project"));
    }

    public List<RemediationFix> history(String projectId, String userId) {
        return fixes.findByProjectIdAndUserIdOrderByCreatedAtDesc(projectId, userId);
    }

    public RemediationFix generate(String projectId, String userId, String riskId) {
        if (riskId == null || riskId.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "riskId is required");
        AIAnalysis analysis = latestStructured(projectId, userId);
        Map<String, Object> risk = findRisk(analysis, riskId);

        if (fixes.countByProjectIdAndUserIdAndCreatedAtAfter(projectId, userId, LocalDateTime.now().minusHours(1)) >= maxPerHour) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Fix generation limit reached for this project; try again later");
        }

        RemediationFix fix = new RemediationFix();
        fix.setProjectId(projectId);
        fix.setUserId(userId);
        fix.setAnalysisId(analysis.getId());
        fix.setRiskId(riskId);
        fix.setRiskTitle(String.valueOf(risk.get("title")));
        fix.setRiskSeverity(String.valueOf(risk.get("severity")));
        fix.setStatus("PENDING");
        fix.setCreatedAt(LocalDateTime.now());
        fix = fixes.save(fix);

        try {
            Map<String, Object> result = genAI.remediate(buildRequest(analysis, risk));
            fix.setResult(result);
            fix.setStatus("COMPLETED");
            fix.setCompletedAt(LocalDateTime.now());
            return fixes.save(fix);
        } catch (GenAIException e) {
            fix.setStatus("FAILED");
            fix.setError(e.getMessage());
            fix.setCompletedAt(LocalDateTime.now());
            fixes.save(fix);
            throw e;
        }
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> findRisk(AIAnalysis analysis, String riskId) {
        Object risks = analysis.getStructuredReport().get("risks");
        if (risks instanceof List<?> list) {
            for (Object o : list) {
                if (o instanceof Map<?, ?> m && riskId.equals(String.valueOf(m.get("id")))) return (Map<String, Object>) m;
            }
        }
        throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Risk " + riskId + " not found in this analysis");
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> buildRequest(AIAnalysis analysis, Map<String, Object> risk) {
        Map<String, Object> riskIn = new LinkedHashMap<>();
        for (String k : List.of("id", "title", "category", "severity", "description", "rootCause", "recommendedSolution")) {
            Object v = risk.get(k);
            if (v != null) riskIn.put(k, v);
        }
        Map<String, Object> req = new LinkedHashMap<>();
        req.put("projectId", analysis.getProjectId());
        req.put("architecture", architectureOf(analysis));
        req.put("risk", riskIn);
        if (analysis.getTechStack() != null) req.put("techStack", analysis.getTechStack());
        req.put("files", AIService.toFileMaps(analysis.getSourceFiles()));
        return req;
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> architectureOf(AIAnalysis a) {
        try {
            Map<String, Object> all = new com.fasterxml.jackson.databind.ObjectMapper().readValue(a.getArchitectureJson(), Map.class);
            Map<String, Object> arch = new LinkedHashMap<>();
            for (String k : List.of("name", "services", "database", "communication")) {
                if (all.get(k) != null) arch.put(k, all.get(k));
            }
            return arch;
        } catch (Exception e) {
            return Map.of();
        }
    }
}
