package com.MicroGuardAI.architectureservice.service;

import com.MicroGuardAI.architectureservice.dto.CreateArchitectureRequest;
import com.MicroGuardAI.architectureservice.dto.ArchitectureResponse;
import com.MicroGuardAI.architectureservice.models.Architecture;
import com.MicroGuardAI.architectureservice.repository.ArchitectureRepository;
import com.MicroGuardAI.architectureservice.validation.UploadValidator;
import lombok.AllArgsConstructor;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Service
@AllArgsConstructor
public class ArchitectureService {

    private final ArchitectureRepository repository;
    private final KafkaTemplate<String, String> kafkaTemplate;

    public ArchitectureResponse create(String userId, CreateArchitectureRequest req){

        // 2.0: validate (authoritative), then redact secrets in uploaded files. Basic requests pass untouched.
        UploadValidator.validate(req);
        UploadValidator.sanitize(req);

        Architecture a = new Architecture();
        a.setUserId(userId);

        // ✅ FIX START
        String projectId = java.util.UUID.randomUUID().toString();
        a.setProjectId(projectId);

        String architectureJson;
        try {
            architectureJson = new com.fasterxml.jackson.databind.ObjectMapper()
                    .writeValueAsString(req);
        } catch (Exception e) {
            throw new RuntimeException("Error converting request to JSON");
        }

        a.setArchitectureJson(architectureJson);
        a.setAnalysisMode(req.getAnalysisMode());
        // ✅ FIX END

        a.setCreatedAt(LocalDateTime.now());

        Architecture saved = repository.save(a);

        String event = saved.getProjectId() + "|" + saved.getUserId() + "|" + saved.getArchitectureJson();
        kafkaTemplate.send("ARCHITECTURE_SUBMITTED", event);

        ArchitectureResponse res = new ArchitectureResponse();
        res.setId(saved.getId());
        res.setProjectId(saved.getProjectId());
        res.setArchitectureJson(withoutFileContents(req));
        res.setCreatedAt(saved.getCreatedAt());

        return res;
    }

    /** Response echo must not return (redacted) file contents to the browser — names only. */
    private String withoutFileContents(CreateArchitectureRequest req) {
        try {
            com.fasterxml.jackson.databind.ObjectMapper om = new com.fasterxml.jackson.databind.ObjectMapper();
            com.fasterxml.jackson.databind.node.ObjectNode node = om.valueToTree(req);
            if (node.has("files")) {
                com.fasterxml.jackson.databind.node.ArrayNode names = om.createArrayNode();
                node.get("files").forEach(f -> names.add(f.get("name").asText()));
                node.remove("files");
                node.set("fileNames", names);
            }
            return om.writeValueAsString(node);
        } catch (Exception e) {
            throw new RuntimeException("Error converting request to JSON");
        }
    }
}
