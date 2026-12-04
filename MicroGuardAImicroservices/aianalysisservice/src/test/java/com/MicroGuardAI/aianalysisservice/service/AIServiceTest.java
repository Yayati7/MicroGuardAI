package com.MicroGuardAI.aianalysisservice.service;

import com.MicroGuardAI.aianalysisservice.client.GenAIClient;
import com.MicroGuardAI.aianalysisservice.exception.GenAIException;
import com.MicroGuardAI.aianalysisservice.models.AIAnalysis;
import com.MicroGuardAI.aianalysisservice.repository.AIAnalysisRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AIServiceTest {

    AIAnalysisRepository repo = mock(AIAnalysisRepository.class);
    RestTemplate rest = mock(RestTemplate.class);
    GenAIClient genAI = mock(GenAIClient.class);
    AIService service;

    static final String MSG = "p1|u1|{\"name\":\"pay\",\"services\":[],\"database\":\"PG\",\"communication\":\"REST\","
            + "\"analysisMode\":\"ADVANCED\",\"files\":[{\"name\":\"a.yml\",\"content\":\"x: 1\"}]}";

    @BeforeEach
    void setUp() {
        service = new AIService(repo, rest, genAI);
        ReflectionTestUtils.setField(service, "apiKey", "test-key");
        ReflectionTestUtils.setField(service, "mistralBaseUrl", "https://api.mistral.ai/v1");
        ReflectionTestUtils.setField(service, "userServiceUrl", "http://user:8081");
    }

    AIAnalysis saved() {
        ArgumentCaptor<AIAnalysis> c = ArgumentCaptor.forClass(AIAnalysis.class);
        verify(repo).save(c.capture());
        return c.getValue();
    }

    @Test
    void ragSuccessStoresStructuredReportAndWritesTextBack() {
        Map<String, Object> report = Map.of("score", 70, "textReport", "Architecture score: 70/100", "ragUsed", true,
                "model", "m", "warnings", List.of("w"), "risks", List.of(Map.of("id", "R1", "title", "t")));
        when(genAI.analyze(anyMap())).thenReturn(report);

        service.consume(MSG);

        AIAnalysis a = saved();
        assertEquals("COMPLETED", a.getStatus());
        assertEquals("Architecture score: 70/100", a.getResult());
        assertTrue(a.getRagUsed());
        assertEquals(report, a.getStructuredReport());
        assertEquals("ADVANCED", a.getAnalysisMode());
        assertEquals(1, a.getSourceFiles().size());
        assertFalse(a.getArchitectureJson().contains("x: 1"));
        // legacy write-back of the text form to user-service, to the configured URL
        verify(rest).exchange(eq("http://user:8081/api/projects/update-result"), eq(HttpMethod.PUT), any(), eq(Void.class));
        verify(rest, never()).postForEntity(anyString(), any(), eq(Map.class));
        // request sent to GenAI carries redacted files and tech stack but no userId
        @SuppressWarnings("unchecked") ArgumentCaptor<Map<String, Object>> req = ArgumentCaptor.forClass(Map.class);
        verify(genAI).analyze(req.capture());
        assertFalse(req.getValue().containsKey("userId"));
        assertEquals("ADVANCED", req.getValue().get("analysisMode"));
        assertEquals(1, ((List<?>) req.getValue().get("files")).size());
    }

    @Test
    void genAiDownFallsBackToLegacyMistralPrompt() {
        when(genAI.analyze(anyMap())).thenThrow(new GenAIException(HttpStatus.SERVICE_UNAVAILABLE, "down"));
        Map<String, Object> mistral = Map.of("choices", List.of(Map.of("message", Map.of("content", "legacy answer"))));
        when(rest.postForEntity(eq("https://api.mistral.ai/v1/chat/completions"), any(), eq(Map.class)))
                .thenReturn(ResponseEntity.ok(mistral));

        service.consume(MSG);

        AIAnalysis a = saved();
        assertEquals("FALLBACK", a.getStatus());
        assertEquals("legacy answer", a.getResult());
        assertNull(a.getStructuredReport());
        assertFalse(a.getRagUsed());
    }

    @Test
    void freeTextPayloadUsesLegacyPathWithoutCallingGenAi() {
        Map<String, Object> mistral = Map.of("choices", List.of(Map.of("message", Map.of("content", "ok"))));
        when(rest.postForEntity(anyString(), any(), eq(Map.class))).thenReturn(ResponseEntity.ok(mistral));
        service.consume("p|u|plain text architecture");
        verifyNoInteractions(genAI);
        assertEquals("ok", saved().getResult());
    }

    @Test
    void everythingFailingStoresFailedRecordLikeBefore() {
        when(genAI.analyze(anyMap())).thenThrow(new GenAIException(HttpStatus.BAD_GATEWAY, "x"));
        when(rest.postForEntity(anyString(), any(), eq(Map.class))).thenThrow(new RuntimeException("mistral down"));
        service.consume(MSG);
        AIAnalysis a = saved();
        assertEquals("FAILED", a.getStatus());
        assertTrue(a.getResult().startsWith("AI processing failed: "));
        assertEquals("p1", a.getProjectId());
    }
}
