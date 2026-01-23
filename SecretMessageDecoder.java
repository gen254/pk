import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class SecretMessageDecoder {
    public static void printSecretMessage(String docUrl) throws IOException {
        String html = fetch(docUrl);
        List<List<String>> rows = extractTableRows(html);

        Map<Long, String> grid = new HashMap<>();
        int maxX = -1;
        int maxY = -1;

        for (List<String> row : rows) {
            if (row.size() < 3) {
                continue;
            }
            String xText = normalizeCell(row.get(0));
            String charText = normalizeCell(row.get(1));
            String yText = normalizeCell(row.get(2));

            Integer x = tryParseInt(xText);
            Integer y = tryParseInt(yText);
            if (x == null || y == null) {
                continue;
            }

            String ch = charText.isEmpty() ? " " : charText;
            long key = packKey(x, y);
            grid.put(key, ch);
            if (x > maxX) {
                maxX = x;
            }
            if (y > maxY) {
                maxY = y;
            }
        }

        if (maxX < 0 || maxY < 0) {
            return;
        }

        // The example uses (0,0) at the bottom-left, so print from maxY down.
        for (int y = maxY; y >= 0; y--) {
            StringBuilder line = new StringBuilder();
            for (int x = 0; x <= maxX; x++) {
                String ch = grid.get(packKey(x, y));
                line.append(ch == null ? " " : ch);
            }
            System.out.println(line.toString());
        }
    }

    public static void main(String[] args) throws IOException {
        if (args.length != 1) {
            System.err.println("Usage: java SecretMessageDecoder <published-doc-url>");
            return;
        }
        printSecretMessage(args[0]);
    }

    private static String fetch(String url) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(15000);

        int code = connection.getResponseCode();
        if (code != HttpURLConnection.HTTP_OK) {
            throw new IOException("HTTP request failed with code " + code);
        }

        StringBuilder response = new StringBuilder();
        try (InputStream input = connection.getInputStream();
             InputStreamReader isr = new InputStreamReader(input, StandardCharsets.UTF_8);
             BufferedReader reader = new BufferedReader(isr)) {
            String line;
            while ((line = reader.readLine()) != null) {
                response.append(line).append('\n');
            }
        }
        return response.toString();
    }

    private static List<List<String>> extractTableRows(String html) {
        List<List<String>> rows = new ArrayList<>();
        Pattern rowPattern = Pattern.compile("(?is)<tr[^>]*>(.*?)</tr>");
        Pattern cellPattern = Pattern.compile("(?is)<t[dh][^>]*>(.*?)</t[dh]>");

        Matcher rowMatcher = rowPattern.matcher(html);
        while (rowMatcher.find()) {
            String rowHtml = rowMatcher.group(1);
            Matcher cellMatcher = cellPattern.matcher(rowHtml);
            List<String> cells = new ArrayList<>();
            while (cellMatcher.find()) {
                cells.add(cellMatcher.group(1));
            }
            if (!cells.isEmpty()) {
                rows.add(cells);
            }
        }
        return rows;
    }

    private static String normalizeCell(String htmlCell) {
        String text = stripTags(htmlCell);
        text = decodeHtmlEntities(text);
        text = text.replace('\u00A0', ' ');
        return text.trim();
    }

    private static String stripTags(String html) {
        return html.replaceAll("(?is)<[^>]+>", "");
    }

    private static String decodeHtmlEntities(String input) {
        StringBuilder out = new StringBuilder();
        int length = input.length();
        for (int i = 0; i < length; i++) {
            char c = input.charAt(i);
            if (c == '&') {
                int semi = input.indexOf(';', i + 1);
                if (semi > i) {
                    String entity = input.substring(i + 1, semi);
                    String decoded = decodeEntity(entity);
                    if (decoded != null) {
                        out.append(decoded);
                        i = semi;
                        continue;
                    }
                }
            }
            out.append(c);
        }
        return out.toString();
    }

    private static String decodeEntity(String entity) {
        switch (entity) {
            case "nbsp":
                return " ";
            case "amp":
                return "&";
            case "lt":
                return "<";
            case "gt":
                return ">";
            case "quot":
                return "\"";
            case "apos":
                return "'";
            default:
                break;
        }
        if (entity.startsWith("#x") || entity.startsWith("#X")) {
            String hex = entity.substring(2);
            return decodeCodePoint(hex, 16);
        }
        if (entity.startsWith("#")) {
            String dec = entity.substring(1);
            return decodeCodePoint(dec, 10);
        }
        return null;
    }

    private static String decodeCodePoint(String value, int radix) {
        try {
            int codePoint = Integer.parseInt(value, radix);
            if (Character.isValidCodePoint(codePoint)) {
                return new String(Character.toChars(codePoint));
            }
        } catch (NumberFormatException ignored) {
            // Fall through and return null.
        }
        return null;
    }

    private static Integer tryParseInt(String value) {
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    private static long packKey(int x, int y) {
        return (((long) x) << 32) ^ (y & 0xffffffffL);
    }
}
