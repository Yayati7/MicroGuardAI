package com.MicroGuardAI.aianalysisservice.models;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Document(collection = "ai_analysis")
@Data
public class AIAnalysis {

    @Id
    private String id;

    private String projectId;
    private String userId;

    private String architectureJson;

    private String result;

    private LocalDateTime createdAt;

    // ── 2.0 (all nullable: documents written by 1.0 remain valid) ──────────────
    /** BASIC | ADVANCED */
    private String analysisMode;
    /** COMPLETED | FALLBACK (legacy Mistral prompt used) | FAILED */
    private String status;
    private Boolean ragUsed;
    private String model;
    private Map<String, Object> techStack;
    /** Structured RAG report: score, summary, risks[], references[] (see GenAI AnalysisResponse). */
    private Map<String, Object> structuredReport;
    private List<String> warnings;
    /** Never serialised to API clients. */
    @JsonIgnore
    private List<SourceFileDoc> sourceFiles;
}
