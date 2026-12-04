package com.MicroGuardAI.aianalysisservice.dto;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ArchitectureEventTest {

    @Test
    void legacyBasicPayloadStillParses() {
        String json = "{\"name\":\"pay\",\"services\":[],\"database\":\"PostgreSQL\",\"communication\":\"REST|Kafka\"}";
        ArchitectureEvent e = ArchitectureEvent.parse("p1|u1|" + json);
        assertEquals("p1", e.projectId());
        assertEquals("u1", e.userId());
        assertTrue(e.jsonValid());
        assertEquals("BASIC", e.analysisMode());
        assertEquals("REST|Kafka", e.architecture().get("communication"));   // '|' inside JSON survives
        assertTrue(e.files().isEmpty());
        assertNull(e.techStack());
    }

    @Test
    void advancedPayloadSeparatesFilesFromStoredJson() {
        String json = "{\"name\":\"pay\",\"database\":\"PG\",\"communication\":\"REST\",\"analysisMode\":\"ADVANCED\","
                + "\"techStack\":{\"backendFramework\":\"Spring Boot\"},"
                + "\"files\":[{\"name\":\"application.yml\",\"content\":\"a: b | c\"}]}";
        ArchitectureEvent e = ArchitectureEvent.parse("p|u|" + json);
        assertEquals("ADVANCED", e.analysisMode());
        assertEquals("Spring Boot", e.techStack().get("backendFramework"));
        assertEquals(1, e.files().size());
        assertEquals("a: b | c", e.files().get(0).getContent());
        assertFalse(e.architectureJson().contains("a: b"), "file contents must not be stored in architectureJson");
        assertTrue(e.architectureJson().contains("fileNames"));
    }

    @Test
    void freeTextPayloadIsKeptForLegacyPath() {
        ArchitectureEvent e = ArchitectureEvent.parse("p|u|just some text");
        assertFalse(e.jsonValid());
        assertEquals("just some text", e.architectureJson());
    }

    @Test
    void malformedFramingRejected() {
        assertThrows(IllegalArgumentException.class, () -> ArchitectureEvent.parse("only-one-part"));
    }
}
