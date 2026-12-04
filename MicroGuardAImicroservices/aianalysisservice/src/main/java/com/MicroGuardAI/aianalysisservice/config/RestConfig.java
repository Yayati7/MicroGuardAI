package com.MicroGuardAI.aianalysisservice.config;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.web.client.RestTemplate;

import java.time.Duration;

@Configuration
public class RestConfig {

    /** Existing bean (Mistral legacy call + user-service write-back), now with timeouts. */
    @Bean
    @Primary
    public RestTemplate restTemplate(RestTemplateBuilder builder) {
        return builder
                .connectTimeout(Duration.ofSeconds(10))
                .readTimeout(Duration.ofSeconds(120))
                .build();
    }

    /** Dedicated template for the Python GenAI service (LLM calls can be slow). */
    @Bean
    @Qualifier("genAiRestTemplate")
    public RestTemplate genAiRestTemplate(RestTemplateBuilder builder,
                                          @Value("${genai.timeout-seconds:240}") long timeoutSeconds) {
        return builder
                .connectTimeout(Duration.ofSeconds(5))
                .readTimeout(Duration.ofSeconds(timeoutSeconds))
                .build();
    }
}
