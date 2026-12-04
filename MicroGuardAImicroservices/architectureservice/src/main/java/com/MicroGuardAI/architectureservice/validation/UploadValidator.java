package com.MicroGuardAI.architectureservice.validation;

import com.MicroGuardAI.architectureservice.dto.CreateArchitectureRequest;
import com.MicroGuardAI.architectureservice.dto.TechStack;
import com.MicroGuardAI.architectureservice.dto.UploadedFile;
import com.MicroGuardAI.architectureservice.exception.ValidationException;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** Server-side (authoritative) validation of the request and the optional text uploads. */
public final class UploadValidator {

    public static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "java", "kt", "yml", "yaml", "properties", "xml", "json", "gradle", "kts",
            "toml", "py", "js", "ts", "conf", "sql");
    public static final int MAX_FILES = 5;
    public static final int MAX_FILE_BYTES = 100 * 1024;
    public static final int MAX_TOTAL_BYTES = 200 * 1024;
    public static final int MAX_TEXT_FIELD = 200;
    public static final Set<String> MODES = Set.of("BASIC", "ADVANCED");

    private UploadValidator() {}

    /** Validates the request and normalises {@code analysisMode}. Throws {@link ValidationException}. */
    public static void validate(CreateArchitectureRequest req) {
        if (req == null) throw new ValidationException("Request body is required");

        limit("name", req.getName(), 100);
        limit("database", req.getDatabase(), MAX_TEXT_FIELD);
        limit("communication", req.getCommunication(), MAX_TEXT_FIELD);
        if (req.getServices() != null) {
            if (req.getServices().size() > 50) throw new ValidationException("Too many services (max 50)");
            req.getServices().forEach(s -> limit("service", s, 100));
        }

        String mode = req.getAnalysisMode() == null || req.getAnalysisMode().isBlank()
                ? "BASIC" : req.getAnalysisMode().trim().toUpperCase(Locale.ROOT);
        if (!MODES.contains(mode)) throw new ValidationException("analysisMode must be BASIC or ADVANCED");
        req.setAnalysisMode(mode);

        TechStack ts = req.getTechStack();
        if (ts != null) {
            limit("backendFramework", ts.getBackendFramework(), 60);
            limit("language", ts.getLanguage(), 60);
            limit("frameworkVersion", ts.getFrameworkVersion(), 30);
            limit("authMechanism", ts.getAuthMechanism(), 60);
        }

        List<UploadedFile> files = req.getFiles();
        if (files == null || files.isEmpty()) return;
        if ("BASIC".equals(mode)) throw new ValidationException("Files can only be attached in ADVANCED mode");
        if (files.size() > MAX_FILES) throw new ValidationException("At most " + MAX_FILES + " files are allowed");

        long total = 0;
        for (UploadedFile f : files) {
            validateFile(f);
            total += f.getContent().getBytes(StandardCharsets.UTF_8).length;
        }
        if (total > MAX_TOTAL_BYTES) throw new ValidationException("Total upload size exceeds " + (MAX_TOTAL_BYTES / 1024) + " KB");
    }

    /** Keeps only the base name and redacts secrets. Call after {@link #validate}. */
    public static void sanitize(CreateArchitectureRequest req) {
        if (req.getFiles() == null) return;
        for (UploadedFile f : req.getFiles()) {
            f.setName(baseName(f.getName()));
            f.setContent(SensitiveDataRedactor.redact(f.getContent()));
        }
    }

    static void validateFile(UploadedFile f) {
        if (f == null || f.getName() == null || f.getName().isBlank() || f.getContent() == null) {
            throw new ValidationException("Each file needs a name and content");
        }
        String name = baseName(f.getName());
        if (name.isEmpty() || name.startsWith(".")) throw new ValidationException(name + ": hidden or unnamed files are not allowed");
        int dot = name.lastIndexOf('.');
        String ext = dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new ValidationException(name + ": file type \"." + ext + "\" is not allowed");
        }
        int bytes = f.getContent().getBytes(StandardCharsets.UTF_8).length;
        if (bytes > MAX_FILE_BYTES) throw new ValidationException(name + ": larger than " + (MAX_FILE_BYTES / 1024) + " KB");
        String c = f.getContent();
        if (c.indexOf('\u0000') >= 0 || c.indexOf('�') >= 0) {
            throw new ValidationException(name + ": not a UTF-8 text file");
        }
    }

    static String baseName(String name) {
        String n = name == null ? "" : name.replace('\\', '/');
        return n.substring(n.lastIndexOf('/') + 1).trim();
    }

    private static void limit(String field, String value, int max) {
        if (value != null && value.length() > max) {
            throw new ValidationException(field + " must be at most " + max + " characters");
        }
    }
}
