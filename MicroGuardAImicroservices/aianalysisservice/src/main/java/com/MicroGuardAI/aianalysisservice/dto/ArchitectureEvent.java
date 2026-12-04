package com.MicroGuardAI.aianalysisservice.dto;

import com.MicroGuardAI.aianalysisservice.models.SourceFileDoc;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Kafka payload {@code projectId|userId|architectureJson}. Framing is unchanged from 1.0 (split limit 3, so '|'
 * inside the JSON is safe). 2.0 only adds optional JSON fields: analysisMode, techStack, files[].
 */
public record ArchitectureEvent(String projectId, String userId, String architectureJson,
                                String analysisMode, Map<String, Object> techStack,
                                Map<String, Object> architecture, List<SourceFileDoc> files, boolean jsonValid) {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    public static ArchitectureEvent parse(String message) {
        String[] parts = message.split("\\|", 3);
        if (parts.length < 3) throw new IllegalArgumentException("Malformed ARCHITECTURE_SUBMITTED event");
        String projectId = parts[0], userId = parts[1], json = parts[2];
        try {
            ObjectNode root = (ObjectNode) MAPPER.readTree(json);
            List<SourceFileDoc> files = new ArrayList<>();
            JsonNode f = root.get("files");
            if (f != null && f.isArray()) {
                f.forEach(n -> files.add(new SourceFileDoc(n.path("name").asText(""), n.path("content").asText(""))));
                // file contents are kept separately and never stored inside architectureJson
                com.fasterxml.jackson.databind.node.ArrayNode names = MAPPER.createArrayNode();
                files.forEach(x -> names.add(x.getName()));
                root.remove("files");
                root.set("fileNames", names);
            }
            String mode = root.path("analysisMode").asText("BASIC");
            @SuppressWarnings("unchecked")
            Map<String, Object> ts = root.has("techStack") ? MAPPER.convertValue(root.get("techStack"), Map.class) : null;
            Map<String, Object> arch = new java.util.LinkedHashMap<>();
            arch.put("name", root.path("name").asText(""));
            arch.put("services", root.has("services") && root.get("services").isArray()
                    ? MAPPER.convertValue(root.get("services"), List.class) : List.of());
            arch.put("database", root.path("database").asText(""));
            arch.put("communication", root.path("communication").asText(""));
            return new ArchitectureEvent(projectId, userId, MAPPER.writeValueAsString(root), mode, ts, arch, files, true);
        } catch (Exception e) {
            // legacy / free-text payload: keep as is, analysed by the legacy path
            return new ArchitectureEvent(projectId, userId, json, "BASIC", null, Map.of(), List.of(), false);
        }
    }

}
