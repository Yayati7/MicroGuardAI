package com.MicroGuardAI.aianalysisservice.client;

import com.MicroGuardAI.aianalysisservice.exception.GenAIException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

import java.io.IOException;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class GenAIClientTest {

    RestTemplate rest = new RestTemplate();
    MockRestServiceServer server = MockRestServiceServer.createServer(rest);
    GenAIClient client = new GenAIClient(rest, "http://genai:8000/", "secret-token");

    @Test
    void sendsInternalTokenAndParsesResponse() {
        server.expect(requestTo("http://genai:8000/api/v1/analysis/generate"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("X-Internal-Token", "secret-token"))
                .andRespond(withSuccess("{\"score\":55,\"ragUsed\":true}", MediaType.APPLICATION_JSON));
        assertEquals(55, client.analyze(Map.of("a", 1)).get("score"));
        server.verify();
    }

    @Test
    void mapsGenAiErrorsToSafeMessages() {
        server.expect(requestTo("http://genai:8000/api/v1/remediation/generate"))
                .andRespond(withStatus(HttpStatus.BAD_GATEWAY).contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"llm_unavailable\",\"detail\":\"Traceback internal\"}"));
        GenAIException e = assertThrows(GenAIException.class, () -> client.remediate(Map.of()));
        assertEquals(HttpStatus.BAD_GATEWAY, e.getStatus());
        assertFalse(e.getMessage().contains("Traceback"));
        assertTrue(e.getMessage().contains("temporarily unavailable"));
    }

    @Test
    void unreachableServiceIs503() {
        server.expect(requestTo("http://genai:8000/api/v1/analysis/generate")).andRespond(request -> { throw new IOException("refused"); });
        GenAIException e = assertThrows(GenAIException.class, () -> client.analyze(Map.of()));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, e.getStatus());
    }
}
