package com.MicroGuardAI.architectureservice.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

/** Optional technology-stack context used by Advanced Analysis / Code Fix mode. */
@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class TechStack {
    private String backendFramework;
    private String language;
    private String frameworkVersion;
    private String authMechanism;
}
