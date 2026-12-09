package co.edu.unipamplona.villadent.modules.clinics.domain.model;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Guards the public slug namespace against the frontend: every literal top-level
 * route of the Angular application must stay reserved for the application, so a
 * clinic can never take over a path the SPA already uses.
 */
class SignupRulesFrontendRoutesTest {

    private static final Pattern CONSTANT = Pattern.compile("export\\s+const\\s+(\\w+)\\s*=\\s*'([^']*)'");
    private static final Pattern PATH_PROPERTY = Pattern.compile("\\bpath\\s*:");
    private static final List<String> ROUTE_FILES = List.of(
            "features/marketing/marketing.routes.ts",
            "features/platform/platform.routes.ts",
            "features/public/public.routes.ts",
            "features/staff/staff.routes.ts");
    private static final List<String> CONSTANT_FILES = List.of(
            "app.routes.ts",
            "core/api/password-change.ts",
            "core/clinic/clinic-availability.guard.ts",
            "core/guards/staff-access.ts");

    private static final Path FRONTEND_APP = resolveFrontendApp();

    @Test
    @DisplayName("CP-RF18-03: every top-level frontend route is a reserved slug")
    void everyTopLevelFrontendRouteIsReserved() throws IOException {
        assertTrue(Files.isDirectory(FRONTEND_APP), "No se encontró el directorio de rutas del frontend: " + FRONTEND_APP);

        Map<String, String> constants = readConstants();
        List<String> topLevelPaths = new ArrayList<>();
        for (String routeFile : ROUTE_FILES) {
            topLevelPaths.addAll(topLevelPathsOf(FRONTEND_APP.resolve(routeFile), constants));
        }

        assertFalse(topLevelPaths.isEmpty(), "No se leyó ninguna ruta de nivel superior del frontend.");

        for (String path : topLevelPaths) {
            String segment = firstSegment(path);
            if (segment.isEmpty() || "**".equals(segment)) {
                continue;
            }
            assertTrue(SignupRules.RESERVED_SLUGS.contains(segment),
                    "La ruta de nivel superior '" + segment + "' no está en SignupRules.RESERVED_SLUGS.");
        }

        String clinicNotFound = constants.get("CLINIC_NOT_FOUND_PATH");
        assertTrue(clinicNotFound != null && SignupRules.RESERVED_SLUGS.contains(clinicNotFound),
                "CLINIC_NOT_FOUND_PATH ('" + clinicNotFound + "') debe estar en SignupRules.RESERVED_SLUGS.");
    }

    private static Map<String, String> readConstants() throws IOException {
        Map<String, String> constants = new TreeMap<>();
        for (String file : CONSTANT_FILES) {
            String source = stripComments(Files.readString(FRONTEND_APP.resolve(file)));
            Matcher matcher = CONSTANT.matcher(source);
            while (matcher.find()) {
                constants.put(matcher.group(1), matcher.group(2));
            }
        }
        return constants;
    }

    private static List<String> topLevelPathsOf(Path routeFile, Map<String, String> constants) throws IOException {
        String source = stripComments(Files.readString(routeFile));
        List<String> paths = new ArrayList<>();
        int depth = 0;
        int index = 0;
        char quote = 0;
        while (index < source.length()) {
            char current = source.charAt(index);
            if (quote != 0) {
                if (current == '\\') {
                    index += 2;
                    continue;
                }
                if (current == quote) {
                    quote = 0;
                }
                index++;
                continue;
            }
            if (current == '\'' || current == '"' || current == '`') {
                quote = current;
                index++;
                continue;
            }
            if (current == '{') {
                depth++;
                index++;
                continue;
            }
            if (current == '}') {
                depth--;
                index++;
                continue;
            }
            if (depth == 1 && source.startsWith("path", index) && isPathProperty(source, index)) {
                Matcher matcher = PATH_PROPERTY.matcher(source);
                matcher.region(index, source.length());
                if (matcher.lookingAt()) {
                    int valueStart = matcher.end();
                    String raw = readPathValue(source, valueStart);
                    paths.add(resolve(raw, constants));
                    index = valueStart;
                    continue;
                }
            }
            index++;
        }
        return paths;
    }

    private static boolean isPathProperty(String source, int index) {
        int after = index + "path".length();
        if (after < source.length() && Character.isJavaIdentifierPart(source.charAt(after))) {
            return false;
        }
        while (after < source.length() && Character.isWhitespace(source.charAt(after))) {
            after++;
        }
        return after < source.length() && source.charAt(after) == ':';
    }

    private static String readPathValue(String source, int start) {
        int index = start;
        while (index < source.length() && Character.isWhitespace(source.charAt(index))) {
            index++;
        }
        if (index >= source.length()) {
            return "";
        }
        char first = source.charAt(index);
        if (first == '\'' || first == '"' || first == '`') {
            return source.substring(index + 1, closingQuote(source, index + 1, first));
        }
        int end = index;
        while (end < source.length() && Character.isJavaIdentifierPart(source.charAt(end))) {
            end++;
        }
        return source.substring(index, end);
    }

    private static int closingQuote(String source, int start, char quote) {
        int index = start;
        while (index < source.length()) {
            char current = source.charAt(index);
            if (current == '\\') {
                index += 2;
                continue;
            }
            if (current == quote) {
                return index;
            }
            index++;
        }
        return source.length();
    }

    private static String resolve(String raw, Map<String, String> constants) {
        if (raw.isEmpty()) {
            return "";
        }
        char first = raw.charAt(0);
        if (first == '\'' || first == '"' || first == '`') {
            return raw.substring(1);
        }
        return constants.getOrDefault(raw, raw);
    }

    private static String firstSegment(String path) {
        int slash = path.indexOf('/');
        return slash < 0 ? path : path.substring(0, slash);
    }

    private static String stripComments(String source) {
        StringBuilder result = new StringBuilder(source.length());
        int index = 0;
        char quote = 0;
        while (index < source.length()) {
            char current = source.charAt(index);
            if (quote != 0) {
                result.append(current);
                if (current == '\\' && index + 1 < source.length()) {
                    result.append(source.charAt(++index));
                } else if (current == quote) {
                    quote = 0;
                }
                index++;
                continue;
            }
            if (current == '\'' || current == '"' || current == '`') {
                quote = current;
                result.append(current);
                index++;
                continue;
            }
            if (current == '/' && index + 1 < source.length() && source.charAt(index + 1) == '/') {
                while (index < source.length() && source.charAt(index) != '\n') {
                    index++;
                }
                continue;
            }
            if (current == '/' && index + 1 < source.length() && source.charAt(index + 1) == '*') {
                index += 2;
                while (index + 1 < source.length() && !(source.charAt(index) == '*' && source.charAt(index + 1) == '/')) {
                    index++;
                }
                index = Math.min(index + 2, source.length());
                continue;
            }
            result.append(current);
            index++;
        }
        return result.toString();
    }

    private static Path resolveFrontendApp() {
        List<Path> candidates = List.of(
                Path.of("..", "frontend", "src", "app"),
                Path.of("Desarrollo", "frontend", "src", "app"));
        for (Path candidate : candidates) {
            if (Files.isDirectory(candidate) && Files.exists(candidate.resolve("app.routes.ts"))) {
                return candidate;
            }
        }
        return candidates.get(0);
    }
}
