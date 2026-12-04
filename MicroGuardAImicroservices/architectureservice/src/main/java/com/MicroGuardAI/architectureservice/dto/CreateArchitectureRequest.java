package com.MicroGuardAI.architectureservice.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;
import java.util.List;

/**
 * The original three inputs (name, database, communication) + legacy "services" are unchanged.
 * Everything below them is optional and only used by "ADVANCED" mode.
 */
@Data
@JsonInclude(JsonInclude.Include.NON_NULL)
public class CreateArchitectureRequest {

    private String name;
    private List<String> services;
    private String database;
    private String communication;

    /** "BASIC" (default) or "ADVANCED". */
    private String analysisMode;
    private TechStack techStack;
    private List<UploadedFile> files;
}
