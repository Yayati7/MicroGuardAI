package com.MicroGuardAI.aianalysisservice.models;

import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.index.CompoundIndex;

import java.time.LocalDateTime;
import java.util.Map;

/** A generated fix proposal. Stored for review/history only — it is never executed or applied. */
@Document(collection = "remediation_fixes")
@CompoundIndex(name = "project_user_created", def = "{'projectId': 1, 'userId': 1, 'createdAt': -1}")
@Data
public class RemediationFix {

    @Id
    private String id;
    private String projectId;
    private String userId;
    private String analysisId;

    private String riskId;
    private String riskTitle;
    private String riskSeverity;

    /** PENDING | COMPLETED | FAILED */
    private String status;
    private String error;

    /** GenAI RemediationResponse: mode, changes[before/after], dependencies, steps, references, ... */
    private Map<String, Object> result;

    private LocalDateTime createdAt;
    private LocalDateTime completedAt;
}
