package com.MicroGuardAI.aianalysisservice.controller;

import com.MicroGuardAI.aianalysisservice.models.AIAnalysis;
import com.MicroGuardAI.aianalysisservice.models.RemediationFix;
import com.MicroGuardAI.aianalysisservice.repository.AIAnalysisRepository;
import com.MicroGuardAI.aianalysisservice.service.RemediationService;
import lombok.AllArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/analysis")
@AllArgsConstructor
public class AIController {

    private final AIAnalysisRepository repository;
    private final RemediationService remediation;

    // ── existing endpoints (same paths/shape; now restricted to the caller's own data) ──
    @GetMapping("/user/{userId}")
    public List<AIAnalysis> getUserHistory(@AuthenticationPrincipal Jwt jwt, @PathVariable String userId){
        if (!jwt.getSubject().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only read your own history");
        }
        return repository.findByUserId(userId);
    }

    @GetMapping("/{projectId}")
    public List<AIAnalysis> getByProjectId(@AuthenticationPrincipal Jwt jwt, @PathVariable String projectId){
        return repository.findByProjectIdAndUserIdOrderByCreatedAtDesc(projectId, jwt.getSubject());
    }

    // ── 2.0 ──────────────────────────────────────────────────────────────────────
    /** Latest structured (RAG) report: score, risks, references. */
    @GetMapping("/{projectId}/report")
    public AIAnalysis report(@AuthenticationPrincipal Jwt jwt, @PathVariable String projectId) {
        return remediation.latestStructured(projectId, jwt.getSubject());
    }

    /** Generate a code/config fix proposal for one risk. Proposal only — never applied automatically. */
    @PostMapping("/{projectId}/remediation")
    public RemediationFix generateFix(@AuthenticationPrincipal Jwt jwt, @PathVariable String projectId,
                                      @RequestBody Map<String, String> body) {
        return remediation.generate(projectId, jwt.getSubject(), body.get("riskId"));
    }

    @GetMapping("/{projectId}/remediation")
    public List<RemediationFix> fixHistory(@AuthenticationPrincipal Jwt jwt, @PathVariable String projectId) {
        return remediation.history(projectId, jwt.getSubject());
    }
}
