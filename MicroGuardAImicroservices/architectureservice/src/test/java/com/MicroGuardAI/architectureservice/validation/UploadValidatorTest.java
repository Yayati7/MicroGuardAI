package com.MicroGuardAI.architectureservice.validation;

import com.MicroGuardAI.architectureservice.dto.CreateArchitectureRequest;
import com.MicroGuardAI.architectureservice.dto.UploadedFile;
import com.MicroGuardAI.architectureservice.exception.ValidationException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class UploadValidatorTest {

    private CreateArchitectureRequest basic() {
        CreateArchitectureRequest r = new CreateArchitectureRequest();
        r.setName("payment");
        r.setDatabase("PostgreSQL");
        r.setCommunication("REST");
        return r;
    }

    private UploadedFile file(String name, String content) {
        UploadedFile f = new UploadedFile();
        f.setName(name);
        f.setContent(content);
        return f;
    }

    @Test
    void basicRequestStillValidAndSerialisesLikeBefore() throws Exception {
        CreateArchitectureRequest r = basic();
        UploadValidator.validate(r);
        assertEquals("BASIC", r.getAnalysisMode());
        String json = new ObjectMapper().writeValueAsString(r);
        assertFalse(json.contains("techStack"));
        assertFalse(json.contains("files"));
        assertTrue(json.contains("\"database\":\"PostgreSQL\""));
    }

    @Test
    void rejectsExecutablesAndHiddenFiles() {
        CreateArchitectureRequest r = basic();
        r.setAnalysisMode("ADVANCED");
        r.setFiles(List.of(file("evil.exe", "MZ")));
        assertThrows(ValidationException.class, () -> UploadValidator.validate(r));
        r.setFiles(List.of(file(".env", "A=B")));
        assertThrows(ValidationException.class, () -> UploadValidator.validate(r));
    }

    @Test
    void rejectsFilesInBasicMode() {
        CreateArchitectureRequest r = basic();
        r.setFiles(List.of(file("A.java", "class A {}")));
        assertThrows(ValidationException.class, () -> UploadValidator.validate(r));
    }

    @Test
    void rejectsOversizedBinaryAndTooMany() {
        CreateArchitectureRequest r = basic();
        r.setAnalysisMode("ADVANCED");
        r.setFiles(List.of(file("Big.java", "x".repeat(UploadValidator.MAX_FILE_BYTES + 1))));
        assertThrows(ValidationException.class, () -> UploadValidator.validate(r));
        r.setFiles(List.of(file("Bin.java", "a\u0000b")));
        assertThrows(ValidationException.class, () -> UploadValidator.validate(r));
        r.setFiles(List.of(file("1.java", "a"), file("2.java", "a"), file("3.java", "a"),
                file("4.java", "a"), file("5.java", "a"), file("6.java", "a")));
        assertThrows(ValidationException.class, () -> UploadValidator.validate(r));
    }

    @Test
    void rejectsUnknownMode() {
        CreateArchitectureRequest r = basic();
        r.setAnalysisMode("HACK");
        assertThrows(ValidationException.class, () -> UploadValidator.validate(r));
    }

    @Test
    void sanitizeStripsPathAndRedactsSecrets() {
        CreateArchitectureRequest r = basic();
        r.setAnalysisMode("advanced");
        r.setFiles(List.of(file("../../etc/application.yml", "spring:\n  datasource:\n    password: hunter2\n")));
        UploadValidator.validate(r);
        UploadValidator.sanitize(r);
        assertEquals("application.yml", r.getFiles().get(0).getName());
        assertFalse(r.getFiles().get(0).getContent().contains("hunter2"));
        assertTrue(r.getFiles().get(0).getContent().contains(SensitiveDataRedactor.MASK));
    }

    @Test
    void redactorHandlesCommonSecretShapes() {
        String in = """
                mistral.api.key=abcdef123456
                spring.datasource.password=${DB_PASSWORD}
                url=jdbc:postgresql://u:p4ss@host/db
                Authorization: Bearer abcdefghijklmnop12345
                "client_secret": "s3cr3t"
                -----BEGIN RSA PRIVATE KEY-----
                MIIB
                -----END RSA PRIVATE KEY-----
                """;
        String out = SensitiveDataRedactor.redact(in);
        assertFalse(out.contains("abcdef123456"));
        assertFalse(out.contains("p4ss"));
        assertFalse(out.contains("abcdefghijklmnop12345"));
        assertFalse(out.contains("s3cr3t"));
        assertFalse(out.contains("MIIB"));
        assertTrue(out.contains("${DB_PASSWORD}"), "placeholders must survive");
    }
}
