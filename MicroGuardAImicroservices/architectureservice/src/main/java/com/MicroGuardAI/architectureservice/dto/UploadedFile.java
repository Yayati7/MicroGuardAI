package com.MicroGuardAI.architectureservice.dto;

import lombok.Data;

/** A text file (config or source) supplied by the user; contents are inert text, never executed. */
@Data
public class UploadedFile {
    private String name;
    private String content;
}
