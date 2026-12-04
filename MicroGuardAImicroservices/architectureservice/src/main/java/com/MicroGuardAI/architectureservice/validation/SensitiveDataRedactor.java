package com.MicroGuardAI.architectureservice.validation;

import java.util.regex.Pattern;

/**
 * Best-effort removal of secrets from user supplied config/source before it is stored, sent through Kafka
 * or placed in an LLM prompt. Defence in depth: the GenAI service redacts again.
 */
public final class SensitiveDataRedactor {

    public static final String MASK = "***REDACTED***";

    private static final Pattern PRIVATE_KEY = Pattern.compile(
            "-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", Pattern.DOTALL);
    // key = value / key: value / "key": "value"  where key looks secret-ish
    private static final Pattern KEY_VALUE = Pattern.compile(
            "(?i)((?:[\\w.\\-]*(?:password|passwd|pwd|secret|token|api[_.\\-]?key|apikey|access[_.\\-]?key|private[_.\\-]?key|credentials?)[\\w.\\-]*)\"?\\s*[:=]\\s*)(\"[^\"\\r\\n]*\"|'[^'\\r\\n]*'|[^\\s\"',;]+)");
    private static final Pattern BEARER = Pattern.compile("(?i)(bearer\\s+)[A-Za-z0-9\\-._~+/]{12,}=*");
    private static final Pattern URL_CREDS = Pattern.compile("(?i)([a-z][a-z0-9+.\\-]*://[^/\\s:@]+:)[^@\\s/]+(@)");
    private static final Pattern AWS_KEY = Pattern.compile("\\bAKIA[0-9A-Z]{16}\\b");
    private static final Pattern JWT = Pattern.compile("\\beyJ[A-Za-z0-9_\\-]{8,}\\.[A-Za-z0-9_\\-]{8,}\\.[A-Za-z0-9_\\-]{8,}\\b");

    private SensitiveDataRedactor() {}

    public static String redact(String text) {
        if (text == null || text.isEmpty()) return text;
        String out = PRIVATE_KEY.matcher(text).replaceAll(MASK);
        out = KEY_VALUE.matcher(out).replaceAll(m -> {
            String v = m.group(2);
            // keep property placeholders such as ${DB_PASSWORD} — they are not secrets
            if (v.startsWith("${") || v.startsWith("\"${") || v.contains(MASK)) {
                return java.util.regex.Matcher.quoteReplacement(m.group());
            }
            String quote = (v.startsWith("\"") ? "\"" : v.startsWith("'") ? "'" : "");
            return java.util.regex.Matcher.quoteReplacement(m.group(1) + quote + MASK + quote);
        });
        out = BEARER.matcher(out).replaceAll("$1" + MASK);
        out = URL_CREDS.matcher(out).replaceAll("$1" + MASK + "$2");
        out = AWS_KEY.matcher(out).replaceAll(MASK);
        out = JWT.matcher(out).replaceAll(MASK);
        return out;
    }
}
