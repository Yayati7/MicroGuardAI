package com.MicroGuardAI.aianalysisservice.models;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** User-supplied (already redacted) config/source text kept so remediation can target the real code. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class SourceFileDoc {
    private String name;
    private String content;
}
