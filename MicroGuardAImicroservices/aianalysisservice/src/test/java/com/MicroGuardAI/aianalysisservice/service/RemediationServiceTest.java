package com.MicroGuardAI.aianalysisservice.service;

import com.MicroGuardAI.aianalysisservice.client.GenAIClient;
import com.MicroGuardAI.aianalysisservice.exception.GenAIException;
import com.MicroGuardAI.aianalysisservice.models.AIAnalysis;
import com.MicroGuardAI.aianalysisservice.models.RemediationFix;
import com.MicroGuardAI.aianalysisservice.models.SourceFileDoc;
import com.MicroGuardAI.aianalysisservice.repository.AIAnalysisRepository;
import com.MicroGuardAI.aianalysisservice.repository.RemediationFixRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RemediationServiceTest {

    AIAnalysisRepository analyses = mock(AIAnalysisRepository.class);
    RemediationFixRepository fixes = mock(RemediationFixRepository.class);
    GenAIClient genAI = mock(GenAIClient.class);
    RemediationService service;

    AIAnalysis analysis() {
        AIAnalysis a = new AIAnalysis();
        a.setId("a1");
        a.setProjectId("p1");
        a.setUserId("u1");
        a.setArchitectureJson("{\"name\":\"pay\",\"database\":\"PG\",\"communication\":\"REST\",\"fileNames\":[\"a.yml\"]}");
        a.setTechStack(Map.of("backendFramework", "Spring Boot"));
        a.setSourceFiles(List.of(new SourceFileDoc("a.yml", "x: 1")));
        a.setStructuredReport(Map.of("risks", List.of(
                Map.of("id", "R1", "title", "No JWT validation", "severity", "High", "category", "Security",
                        "description", "d", "rootCause", "rc", "recommendedSolution", "rs", "references", List.of()))));
        return a;
    }

    @BeforeEach
    void setUp() {
        service = new RemediationService(analyses, fixes, genAI);
        ReflectionTestUtils.setField(service, "maxPerHour", 2);
        when(fixes.save(any())).thenAnswer(i -> i.getArgument(0));
        when(analyses.findByProjectIdAndUserIdOrderByCreatedAtDesc("p1", "u1")).thenReturn(List.of(analysis()));
    }

    @Test
    void generatesAndPersistsFixWithContextualRequest() {
        Map<String, Object> result = Map.of("mode", "TARGETED", "changes", List.of());
        when(genAI.remediate(anyMap())).thenReturn(result);

        RemediationFix fix = service.generate("p1", "u1", "R1");

        assertEquals("COMPLETED", fix.getStatus());
        assertEquals(result, fix.getResult());
        assertEquals("No JWT validation", fix.getRiskTitle());
        @SuppressWarnings("unchecked") ArgumentCaptor<Map<String, Object>> cap = ArgumentCaptor.forClass(Map.class);
        verify(genAI).remediate(cap.capture());
        Map<String, Object> req = cap.getValue();
        assertEquals("pay", ((Map<?, ?>) req.get("architecture")).get("name"));
        assertEquals("R1", ((Map<?, ?>) req.get("risk")).get("id"));
        assertEquals("Spring Boot", ((Map<?, ?>) req.get("techStack")).get("backendFramework"));
        assertEquals(1, ((List<?>) req.get("files")).size());
        assertFalse(req.containsKey("userId"));
    }

    @Test
    void otherUsersCannotSeeOrFixAnalysis() {
        ResponseStatusException e = assertThrows(ResponseStatusException.class, () -> service.generate("p1", "intruder", "R1"));
        assertEquals(HttpStatus.NOT_FOUND, e.getStatusCode());
        verifyNoInteractions(genAI);
    }

    @Test
    void unknownRiskIs404() {
        assertEquals(HttpStatus.NOT_FOUND,
                assertThrows(ResponseStatusException.class, () -> service.generate("p1", "u1", "R99")).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> service.generate("p1", "u1", " ")).getStatusCode());
    }

    @Test
    void failureIsRecordedAsFailedAndRethrown() {
        when(genAI.remediate(anyMap())).thenThrow(new GenAIException(HttpStatus.SERVICE_UNAVAILABLE, "unreachable"));
        assertThrows(GenAIException.class, () -> service.generate("p1", "u1", "R1"));
        ArgumentCaptor<RemediationFix> c = ArgumentCaptor.forClass(RemediationFix.class);
        verify(fixes, atLeast(2)).save(c.capture());
        RemediationFix last = c.getAllValues().get(c.getAllValues().size() - 1);
        assertEquals("FAILED", last.getStatus());
        assertEquals("unreachable", last.getError());
    }

    @Test
    void rateLimitBlocksCostAbuse() {
        when(fixes.countByProjectIdAndUserIdAndCreatedAtAfter(eq("p1"), eq("u1"), any(LocalDateTime.class))).thenReturn(2L);
        assertEquals(HttpStatus.TOO_MANY_REQUESTS,
                assertThrows(ResponseStatusException.class, () -> service.generate("p1", "u1", "R1")).getStatusCode());
        verifyNoInteractions(genAI);
    }
}
