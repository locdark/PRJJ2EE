package com.library.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.library.dto.AiResponseDto;
import com.library.entity.Book;
import com.library.entity.BorrowRecord;
import com.library.entity.Category;
import com.library.entity.Role;
import com.library.entity.SystemSetting;
import com.library.entity.User;
import com.library.repository.BookRepository;
import com.library.repository.BorrowRecordRepository;
import com.library.repository.CategoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.Duration;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiLibrarianService {

    private final BookRepository bookRepository;
    private final CategoryRepository categoryRepository;
    private final BorrowRecordRepository borrowRecordRepository;
    private final AuthService authService;
    private final SystemSettingService systemSettingService;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(12))
            .build();

    @Value("${app.ai.gemini-api-key:}")
    private String defaultEnvGeminiKey;

    private static final String DEFAULT_MODEL = "gemini-flash-lite-latest";

    private static final Pattern PRICE_UNDER_PATTERN = Pattern.compile("(?:dưới|duoi|<|tối đa|toi da|không quá|khong qua|tầm|tam|khoảng|khoang)\\s*(\\d+(?:[.,]\\d+)?)\\s*(k|nghìn|nghin|ngàn|ngan|đ|d|vnđ|vnd)?");
    private static final Pattern PRICE_OVER_PATTERN = Pattern.compile("(?:trên|tren|>|từ|tu)\\s*(\\d+(?:[.,]\\d+)?)\\s*(k|nghìn|nghin|ngàn|ngan|đ|d|vnđ|vnd)?");

    private static final Set<String> STOP_WORDS = Set.of(
            "chào", "xin", "hi", "hello", "alo", "ơi", "ạ", "nhé", "nha", "với", "cho",
            "tôi", "mình", "em", "anh", "chị", "bạn", "shop", "ad", "admin", "thư", "viện",
            "muốn", "cần", "hỏi", "tư", "vấn", "giúp", "tìm", "kiếm", "mua", "thuê", "mượn",
            "sách", "cuốn", "quyển", "tài", "liệu", "giáo", "trình", "nào", "hay", "tốt",
            "nhất", "về", "của", "là", "gì", "có", "không", "được", "bao", "nhiêu", "tiền",
            "giá", "phí", "cách", "làm", "sao", "để", "như", "thế", "mấy", "ngày", "dưới",
            "trên", "tầm", "khoảng", "người", "mới", "bắt", "đầu", "học", "đọc", "bán", "chạy"
    );

    private static final List<String> FALLBACK_MODELS = List.of(
            "gemini-flash-lite-latest",
            "gemini-2.5-flash-lite",
            "gemini-3.1-flash-lite",
            "gemini-3.5-flash-lite",
            "gemini-flash-latest",
            "gemini-2.5-flash"
    );

    // Tier-1 Intents handled 100% locally with live DB (0 LLM tokens!)
    private static final Set<String> LOCAL_ZERO_TOKEN_INTENTS = Set.of(
            "GREETING", "MY_ORDER", "BUY_POLICY", "OVERDUE_RENEW", "RETURN_DAMAGE", "SEPAY_ISSUE", "ACCOUNT_HELP"
    );

    // 30-minute TTL response cache for general non-personal product questions
    private static final long CACHE_TTL_MS = 30L * 60L * 1000L;
    private static final int MAX_CACHE_ENTRIES = 250;
    private final ConcurrentHashMap<String, CachedReply> responseCache = new ConcurrentHashMap<>();

    // Per-user LLM rate limits to prevent key-burning spam
    private final ConcurrentHashMap<Long, UserQuotaWindow> userQuotaMap = new ConcurrentHashMap<>();
    private final AtomicInteger keyRotationCounter = new AtomicInteger(0);

    private record CachedReply(String reply, long expiresAt) {}

    private static class UserQuotaWindow {
        LocalDate day = LocalDate.now();
        int dailyCount = 0;
        long minuteWindowStart = System.currentTimeMillis();
        int minuteCount = 0;
    }

    private synchronized boolean tryConsumeLlmQuota(User user) {
        if (user == null || user.getId() == null) return false;
        boolean isStaff = user.getRole() != null && user.getRole() != Role.ROLE_READER;
        int maxPerMinute = isStaff ? 20 : 6;
        int maxPerDay = isStaff ? 120 : 25;

        UserQuotaWindow w = userQuotaMap.computeIfAbsent(user.getId(), k -> new UserQuotaWindow());
        LocalDate today = LocalDate.now();
        if (!today.equals(w.day)) {
            w.day = today;
            w.dailyCount = 0;
        }
        long now = System.currentTimeMillis();
        if (now - w.minuteWindowStart >= 60_000L) {
            w.minuteWindowStart = now;
            w.minuteCount = 0;
        }
        if (w.minuteCount >= maxPerMinute || w.dailyCount >= maxPerDay) {
            return false;
        }
        w.minuteCount++;
        w.dailyCount++;
        return true;
    }

    public AiResponseDto chatWithAi(String userMessage) {
        User currentUser = null;
        try {
            currentUser = authService.getCurrentUser();
        } catch (Exception ignored) {
        }
        if (currentUser == null) {
            throw new AccessDeniedException("Vui lòng đăng nhập tài khoản để trò chuyện cùng Trợ lý AI!");
        }

        String rawMessage = userMessage != null ? userMessage.trim() : "";
        String query = rawMessage.toLowerCase(Locale.ROOT);

        String intent = detectIntent(query);
        boolean isPureGreeting = "GREETING".equals(intent);

        // 1. Smart product retrieval (keyword + synonym + budget/price + sort intent)
        List<Book> matchedBooks = findRelevantBooks(query, isPureGreeting);
        List<Book> topCatalogBooks = bookRepository.findTop8ByOrderByRatingDesc();
        List<Category> allCategories = categoryRepository.findAll();
        List<String> suggestedTopics = generateSuggestedTopics(query, intent);

        // 2. Live store settings & personal borrow records (strictly for the logged-in user only)
        SystemSetting settings = systemSettingService.getSettings();
        List<BorrowRecord> myRecords = borrowRecordRepository.findByUserIdOrderByBorrowDateDesc(currentUser.getId());
        List<Book> booksToShow = pickBooksToDisplay(intent, matchedBooks, topCatalogBooks);

        // 3. TIER-1 ZERO-TOKEN FAST PATH: Greetings, personal order lookup & fixed store FAQs answered directly from live DB
        if (LOCAL_ZERO_TOKEN_INTENTS.contains(intent)) {
            String instantReply = buildSmartFallbackReply(
                    rawMessage, intent, matchedBooks, topCatalogBooks, settings, currentUser, myRecords
            );
            return AiResponseDto.builder()
                    .reply(instantReply)
                    .recommendedBooks(booksToShow)
                    .suggestedTopics(suggestedTopics)
                    .build();
        }

        // 4. TIER-2 RESPONSE CACHE (30-min TTL) for repeated general product questions -> 0 tokens!
        String cacheKey = query.replaceAll("\\s+", " ").trim();
        CachedReply cached = responseCache.get(cacheKey);
        if (cached != null && cached.expiresAt() > System.currentTimeMillis()) {
            log.info("AI served from 30m cache (0 tokens) for query: {}", cacheKey);
            return AiResponseDto.builder()
                    .reply(cached.reply())
                    .recommendedBooks(booksToShow)
                    .suggestedTopics(suggestedTopics)
                    .build();
        }

        String effectiveApiKey = getEffectiveGeminiApiKey(settings);
        String configuredModel = getEffectiveGeminiModel(settings);
        boolean geminiEnabled = settings == null || settings.isGeminiEnabled();

        // 5. Compact RAG context: Top 6 most relevant books only (saves ~65% input tokens!)
        List<Book> ragBooks = new ArrayList<>();
        for (Book mb : matchedBooks) {
            if (ragBooks.size() >= 6) break;
            ragBooks.add(mb);
        }
        for (Book tb : topCatalogBooks) {
            if (ragBooks.size() >= 6) break;
            if (ragBooks.stream().noneMatch(b -> Objects.equals(b.getId(), tb.getId()))) {
                ragBooks.add(tb);
            }
        }

        // 6. Per-user quota check before calling Gemini API
        if (geminiEnabled && effectiveApiKey != null && !effectiveApiKey.isBlank() && tryConsumeLlmQuota(currentUser)) {
            String geminiReply = callGeminiWithFallback(
                    rawMessage,
                    ragBooks,
                    allCategories,
                    settings,
                    currentUser,
                    myRecords,
                    effectiveApiKey,
                    configuredModel,
                    getEffectiveSystemPrompt(settings)
            );

            if (geminiReply != null && !geminiReply.isBlank()) {
                String cleanReply = geminiReply.trim();
                if (responseCache.size() >= MAX_CACHE_ENTRIES) {
                    responseCache.clear();
                }
                responseCache.put(cacheKey, new CachedReply(cleanReply, System.currentTimeMillis() + CACHE_TTL_MS));
                return AiResponseDto.builder()
                        .reply(cleanReply)
                        .recommendedBooks(booksToShow)
                        .suggestedTopics(suggestedTopics)
                        .build();
            }
        }

        // 7. Context-rich smart fallback (works even if LLM quota is exhausted or rate-limited)
        String fallbackReply = buildSmartFallbackReply(
                rawMessage,
                intent,
                matchedBooks,
                topCatalogBooks,
                settings,
                currentUser,
                myRecords
        );

        return AiResponseDto.builder()
                .reply(fallbackReply)
                .recommendedBooks(booksToShow)
                .suggestedTopics(suggestedTopics)
                .build();
    }

    private List<Book> pickBooksToDisplay(String intent, List<Book> matchedBooks, List<Book> topCatalogBooks) {
        if ("GREETING".equals(intent)) {
            return topCatalogBooks.stream().limit(3).collect(Collectors.toList());
        }
        if ("SEPAY_ISSUE".equals(intent) || "ACCOUNT_HELP".equals(intent) || "MY_ORDER".equals(intent)) {
            return matchedBooks.stream().limit(2).collect(Collectors.toList());
        }
        if (!matchedBooks.isEmpty()) {
            return matchedBooks.stream().limit(4).collect(Collectors.toList());
        }
        return topCatalogBooks.stream().limit(4).collect(Collectors.toList());
    }

    private String detectIntent(String query) {
        String clean = query.replaceAll("[!.,?~]", "").trim();
        if (Set.of(
                "chào", "xin chào", "chao", "xin chao", "hi", "hello", "alo", "chào bạn",
                "chào shop", "chào ad", "chào thư viện", "bạn ơi", "ad ơi", "ai ơi", "tư vấn", "tư vấn giúp mình"
        ).contains(clean)) {
            return "GREETING";
        }
        if (query.contains("đang mượn") || query.contains("phiếu của tôi") || query.contains("đơn của tôi")
                || query.contains("sách của tôi") || query.contains("hạn trả của tôi") || query.contains("tôi có bị phạt")) {
            return "MY_ORDER";
        }
        if ((query.contains("chuyển khoản") || query.contains("sepay") || query.contains("vietqr") || query.contains("thanh toán"))
                && (query.contains("chưa duyệt") || query.contains("lỗi") || query.contains("sai nội dung")
                || query.contains("nhầm") || query.contains("không nhận") || query.contains("chậm") || query.contains("mất tiền"))) {
            return "SEPAY_ISSUE";
        }
        if (query.contains("hỏng") || query.contains("rách") || query.contains("mất sách") || query.contains("bồi thường")
                || query.contains("đổi trả") || query.contains("hoàn tiền") || query.contains("hủy phiếu") || query.contains("hủy đơn")) {
            return "RETURN_DAMAGE";
        }
        if (query.contains("quá hạn") || query.contains("trễ hạn") || query.contains("phạt") || query.contains("gia hạn")) {
            return "OVERDUE_RENEW";
        }
        if (query.contains("đăng nhập") || query.contains("google") || query.contains("quên mật khẩu")
                || query.contains("khóa tài khoản") || query.contains("cộng tác viên") || query.contains("ctv")) {
            return "ACCOUNT_HELP";
        }
        if (query.contains("hướng dẫn") || query.contains("cách mua") || query.contains("cách mượn")
                || query.contains("quy trình") || query.contains("thanh toán") || query.contains("phí thuê")
                || query.contains("chính sách") || query.contains("quy định") || query.contains("mở cửa") || query.contains("địa chỉ")) {
            return "BUY_POLICY";
        }
        return "PRODUCT_SEARCH";
    }

    private String normalizeModelName(String model) {
        if (model == null || model.trim().isEmpty()) {
            return DEFAULT_MODEL;
        }
        String m = model.trim();
        if (m.startsWith("models/")) {
            m = m.substring("models/".length());
        }
        if ("gemini-1.5-flash".equalsIgnoreCase(m)
                || "gemini-1.5-pro".equalsIgnoreCase(m)
                || "gemini-2.0-flash".equalsIgnoreCase(m)
                || "gemini-pro".equalsIgnoreCase(m)) {
            return DEFAULT_MODEL;
        }
        return m;
    }

    private String callGeminiWithFallback(
            String userMessage,
            List<Book> contextBooks,
            List<Category> allCategories,
            SystemSetting settings,
            User currentUser,
            List<BorrowRecord> myRecords,
            String primaryKey,
            String requestedModel,
            String systemPrompt
    ) {
        String normalizedRequested = normalizeModelName(requestedModel);
        LinkedHashSet<String> modelsToTry = new LinkedHashSet<>();
        modelsToTry.add(normalizedRequested);
        modelsToTry.addAll(FALLBACK_MODELS);

        // Support multi-key pool separated by comma or newline with round-robin rotation
        List<String> keyPool = new ArrayList<>();
        for (String rawSource : List.of(
                primaryKey != null ? primaryKey : "",
                defaultEnvGeminiKey != null ? defaultEnvGeminiKey : ""
        )) {
            for (String k : rawSource.split("[,\\r\\n]+")) {
                String trimmed = k.trim();
                if (!trimmed.isEmpty() && !keyPool.contains(trimmed)) {
                    keyPool.add(trimmed);
                }
            }
        }
        if (keyPool.size() > 1) {
            int offset = Math.floorMod(keyRotationCounter.getAndIncrement(), keyPool.size());
            Collections.rotate(keyPool, -offset);
        }

        String promptText = buildComprehensiveConsultantPrompt(
                userMessage, contextBooks, allCategories, settings, currentUser, myRecords, systemPrompt
        );

        for (String key : keyPool) {
            for (String model : modelsToTry) {
                try {
                    String reply = executeSingleGeminiCall(promptText, key, model);
                    if (reply != null && !reply.isBlank()) {
                        log.info("AI responded successfully using model: {}", model);
                        return reply;
                    }
                } catch (Exception e) {
                    log.debug("Model {} failed: {}", model, e.getMessage());
                }
            }
        }
        return null;
    }

    private String formatVnd(Double amount) {
        if (amount == null) return "150.000đ";
        NumberFormat nf = NumberFormat.getInstance(new Locale("vi", "VN"));
        return nf.format(Math.round(amount)) + "đ";
    }

    private String buildComprehensiveConsultantPrompt(
            String userMessage,
            List<Book> contextBooks,
            List<Category> allCategories,
            SystemSetting settings,
            User currentUser,
            List<BorrowRecord> myRecords,
            String systemPrompt
    ) {
        String siteTitle = settings != null && settings.getSiteTitle() != null ? settings.getSiteTitle() : "SmartLibrary";
        String address = settings != null && settings.getAddress() != null ? settings.getAddress() : "828 Sư Vạn Hạnh, Phường 13, Quận 10, TP. Hồ Chí Minh";
        String phone = settings != null && settings.getContactPhone() != null ? settings.getContactPhone() : "1900 6868";
        String email = settings != null && settings.getContactEmail() != null ? settings.getContactEmail() : "hotro@smartlib.edu.vn";
        String hours = settings != null && settings.getOpeningHours() != null ? settings.getOpeningHours() : "Thứ 2 – Thứ 7 • 07:30 – 21:00";
        int maxBooks = settings != null && settings.getMaxBorrowLimit() != null ? settings.getMaxBorrowLimit() : 5;
        int defaultDays = settings != null && settings.getDefaultBorrowDays() != null ? settings.getDefaultBorrowDays() : 14;
        String bank = settings != null && settings.getSepayBankCode() != null && !settings.getSepayBankCode().isBlank() ? settings.getSepayBankCode() : "TPBank";
        String accNum = settings != null && settings.getSepayAccountNumber() != null && !settings.getSepayAccountNumber().isBlank() ? settings.getSepayAccountNumber() : "49431072004";
        String accName = settings != null && settings.getSepayAccountName() != null && !settings.getSepayAccountName().isBlank() ? settings.getSepayAccountName() : "LE HOAI LOC";

        StringBuilder ctx = new StringBuilder();
        ctx.append("CỬA HÀNG ").append(siteTitle.toUpperCase())
                .append(" | Hotline: ").append(phone)
                .append(" | Giờ: ").append(hours)
                .append(" | Thuê sách giấy: 2.000đ/ngày (14 ngày = ").append(formatVnd(defaultDays * 2000.0))
                .append(", tối đa ").append(maxBooks).append(" cuốn, SePay VietQR ").append(bank).append(" duyệt tự động 2-10s).")
                .append(" | Thuê Ebook PDF: đọc ngay trên web từ 15.000đ/7 ngày, đọc thử 5 trang.\n\n");

        if (!contextBooks.isEmpty()) {
            ctx.append("TOP SÁCH THỰC TẾ TRONG KHO (CHỈ GỢI Ý SÁCH TRONG DANH SÁCH NÀY):\n");
            for (Book b : contextBooks) {
                int avail = b.getAvailableCopies() != null ? b.getAvailableCopies() : 0;
                String desc = b.getDescription() != null ? b.getDescription().trim() : "";
                if (desc.length() > 120) desc = desc.substring(0, 117) + "...";
                ctx.append(String.format(
                        "- \"%s\" | TG: %s | Giá bìa: %s | %s | Tồn: %d (%s) | Kệ: %s | %.1f★ | %s\n",
                        b.getTitle(),
                        b.getAuthor() != null ? b.getAuthor().getName() : "Nhiều tác giả",
                        formatVnd(b.getPrice()),
                        Boolean.TRUE.equals(b.getHasEbook())
                                ? "Ebook " + formatVnd(b.getEbookPrice()) + "/7ng"
                                : "Bản giấy",
                        avail,
                        avail > 0 ? "CÒN" : "HẾT",
                        b.getShelfLocation() != null ? b.getShelfLocation() : "Khu A",
                        b.getRating() != null ? b.getRating() : 4.8,
                        desc
                ));
            }
        }

        return String.format(
                "%s\n\n%s\n" +
                "KHÁCH HỎI: \"%s\"\n" +
                "YÊU CẦU: Trả lời ngắn gọn bằng tiếng Việt (Markdown `-` và `**in đậm**`), chỉ gợi ý sách có trong kho trên (nêu rõ giá bìa, phí thuê 2.000đ/ngày hoặc giá Ebook, còn hàng/vị trí kệ). Không nhắc nhà cung cấp AI.",
                systemPrompt, ctx, userMessage
        );
    }

    private String executeSingleGeminiCall(String promptText, String apiKey, String modelName) throws Exception {
        String cleanModel = modelName.startsWith("models/") ? modelName.substring("models/".length()) : modelName;
        String url = String.format("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s",
                URLEncoder.encode(cleanModel, StandardCharsets.UTF_8),
                URLEncoder.encode(apiKey.trim(), StandardCharsets.UTF_8));

        Map<String, Object> textPart = Map.of("text", promptText);
        Map<String, Object> contentObj = Map.of("parts", List.of(textPart));
        Map<String, Object> generationConfig = Map.of(
                "temperature", 0.55,
                "maxOutputTokens", 420
        );
        Map<String, Object> requestPayload = Map.of(
                "contents", List.of(contentObj),
                "generationConfig", generationConfig
        );

        String jsonBody = objectMapper.writeValueAsString(requestPayload);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .header("Content-Type", "application/json; charset=utf-8")
                .timeout(Duration.ofSeconds(18))
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));

        if (response.statusCode() == 200) {
            JsonNode rootNode = objectMapper.readTree(response.body());
            JsonNode candidates = rootNode.path("candidates");
            if (candidates.isArray() && !candidates.isEmpty()) {
                JsonNode parts = candidates.get(0).path("content").path("parts");
                if (parts.isArray() && !parts.isEmpty()) {
                    return parts.get(0).path("text").asText();
                }
            }
        }
        throw new RuntimeException("HTTP " + response.statusCode() + ": " + response.body());
    }

    public Map<String, Object> listAvailableGeminiModels(String apiKey) {
        SystemSetting settings = systemSettingService.getSettings();
        String effectiveKey = (apiKey != null && !apiKey.trim().isEmpty())
                ? apiKey.trim()
                : getEffectiveGeminiApiKey(settings);

        if (effectiveKey == null || effectiveKey.isEmpty()) {
            return Map.of(
                    "success", false,
                    "message", "Vui lòng nhập API Key để quét danh sách model.",
                    "models", List.of()
            );
        }

        try {
            String url = "https://generativelanguage.googleapis.com/v1beta/models?key=" + URLEncoder.encode(effectiveKey, StandardCharsets.UTF_8);
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .GET()
                    .timeout(Duration.ofSeconds(10))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() != 200) {
                return Map.of(
                        "success", false,
                        "message", "API Key không hợp lệ hoặc bị từ chối (HTTP " + resp.statusCode() + ").",
                        "models", List.of()
                );
            }

            JsonNode root = objectMapper.readTree(resp.body());
            JsonNode modelsNode = root.path("models");
            List<Map<String, String>> availableModels = new ArrayList<>();

            if (modelsNode.isArray()) {
                for (JsonNode m : modelsNode) {
                    boolean supportsGenerate = false;
                    JsonNode methods = m.path("supportedGenerationMethods");
                    if (methods.isArray()) {
                        for (JsonNode method : methods) {
                            if ("generateContent".equalsIgnoreCase(method.asText())) {
                                supportsGenerate = true;
                                break;
                            }
                        }
                    }
                    if (!supportsGenerate) continue;

                    String rawName = m.path("name").asText("");
                    String id = rawName.startsWith("models/") ? rawName.substring("models/".length()) : rawName;
                    if (id.contains("image") || id.contains("tts") || id.contains("lyria") || id.contains("robotics") || id.contains("computer-use") || id.contains("transcribe")) {
                        continue;
                    }
                    String displayName = m.path("displayName").asText(id);
                    String description = m.path("description").asText("");
                    availableModels.add(Map.of(
                            "id", id,
                            "displayName", displayName + " (" + id + ")",
                            "description", description
                    ));
                }
            }

            return Map.of(
                    "success", true,
                    "count", availableModels.size(),
                    "models", availableModels,
                    "recommendedModel", DEFAULT_MODEL,
                    "message", "Đã tìm thấy " + availableModels.size() + " model ngôn ngữ khả dụng!"
            );
        } catch (Exception e) {
            return Map.of(
                    "success", false,
                    "message", "Lỗi khi quét danh sách model: " + e.getMessage(),
                    "models", List.of()
            );
        }
    }

    public Map<String, Object> testGeminiConnection(String apiKey, String model, String customPrompt) {
        SystemSetting settings = systemSettingService.getSettings();
        String effectiveKey = (apiKey != null && !apiKey.trim().isEmpty())
                ? apiKey.trim()
                : getEffectiveGeminiApiKey(settings);

        if (effectiveKey == null || effectiveKey.isEmpty()) {
            return Map.of("success", false, "message", "Vui lòng nhập API Key để kiểm tra kết nối.");
        }

        String requestedModel = (model != null && !model.trim().isEmpty()) ? model.trim() : DEFAULT_MODEL;
        String cleanRequested = requestedModel.startsWith("models/") ? requestedModel.substring("models/".length()) : requestedModel;
        String testQuestion = (customPrompt != null && !customPrompt.trim().isEmpty())
                ? customPrompt.trim()
                : "Xin chào! Hãy giới thiệu ngắn gọn 2 câu về dịch vụ tư vấn chọn sách và thuê sách 2.000đ/ngày của SmartLibrary.";

        LinkedHashSet<String> candidateModels = new LinkedHashSet<>();
        candidateModels.add(cleanRequested);
        if ("gemini-1.5-flash".equalsIgnoreCase(cleanRequested) || "gemini-2.0-flash".equalsIgnoreCase(cleanRequested)) {
            candidateModels.add(DEFAULT_MODEL);
        }
        candidateModels.addAll(FALLBACK_MODELS);

        String lastError = "";
        for (String candidateModel : candidateModels) {
            try {
                long startTime = System.currentTimeMillis();
                String reply = executeSingleGeminiCall(testQuestion, effectiveKey, candidateModel);
                long latency = System.currentTimeMillis() - startTime;

                if (reply != null && !reply.isBlank()) {
                    boolean autoSwitched = !candidateModel.equalsIgnoreCase(cleanRequested);
                    String msg = autoSwitched
                            ? String.format("Model '%s' quá tải — tự động chuyển sang '%s' thành công sau %d ms!", cleanRequested, candidateModel, latency)
                            : String.format("Kết nối thành công! Model '%s' phản hồi sau %d ms.", candidateModel, latency);

                    return Map.of(
                            "success", true,
                            "message", msg,
                            "latencyMs", latency,
                            "requestedModel", cleanRequested,
                            "model", candidateModel,
                            "autoSwitched", autoSwitched,
                            "sampleReply", reply.trim()
                    );
                }
            } catch (Exception e) {
                lastError = e.getMessage();
            }
        }

        return Map.of(
                "success", false,
                "requestedModel", cleanRequested,
                "message", "Không thể gọi model '" + cleanRequested + "'. Chi tiết: " + (lastError.length() > 180 ? lastError.substring(0, 180) + "..." : lastError)
        );
    }

    public Map<String, Object> testGeminiConnection(String apiKey, String model) {
        return testGeminiConnection(apiKey, model, null);
    }

    private String buildSmartFallbackReply(
            String rawMessage,
            String intent,
            List<Book> matchedBooks,
            List<Book> topBooks,
            SystemSetting settings,
            User currentUser,
            List<BorrowRecord> myRecords
    ) {
        String phone = settings != null && settings.getContactPhone() != null ? settings.getContactPhone() : "1900 6868";
        String email = settings != null && settings.getContactEmail() != null ? settings.getContactEmail() : "hotro@smartlib.edu.vn";
        String bank = settings != null && settings.getSepayBankCode() != null && !settings.getSepayBankCode().isBlank() ? settings.getSepayBankCode() : "TPBank";
        String acc = settings != null && settings.getSepayAccountNumber() != null && !settings.getSepayAccountNumber().isBlank() ? settings.getSepayAccountNumber() : "49431072004";
        String owner = settings != null && settings.getSepayAccountName() != null && !settings.getSepayAccountName().isBlank() ? settings.getSepayAccountName() : "LE HOAI LOC";

        switch (intent) {
            case "GREETING":
                return "Xin chào bạn! Mình là **Trợ lý Tư vấn Sách & CSKH 24/7** của **SmartLibrary**.\n\n" +
                        "Mình có thể hỗ trợ ngay:\n" +
                        "- **Gợi ý sách đúng nhu cầu & ngân sách** (kèm giá bìa, tồn kho và vị trí kệ thực tế).\n" +
                        "- **Hướng dẫn đặt mượn & thanh toán SePay VietQR** duyệt tự động chỉ 2.000đ/ngày.\n" +
                        "- **Giải đáp chính sách**: gia hạn, quá hạn, đổi trả, xử lý sự cố chuyển khoản hoặc kiểm tra phiếu mượn của bạn.\n\n" +
                        "Bạn đang tìm sách về chủ đề gì hoặc cần hỗ trợ đơn mượn nào ạ?";

            case "MY_ORDER":
                if (currentUser == null) {
                    return "Để kiểm tra danh sách sách đang mượn, hạn trả và phí phát sinh của riêng bạn, vui lòng bấm nút **Tài khoản** ở góc trên để **đăng nhập** trước nhé! Sau khi đăng nhập xong bạn nhắn lại hoặc mở trực tiếp mục **Giỏ mượn** là xem được ngay.";
                }
                if (myRecords.isEmpty()) {
                    return "Chào **" + currentUser.getFullName() + "**! Hiện tại tài khoản của bạn **chưa có phiếu mượn nào**.\n\nBạn có muốn mình gợi ý vài đầu sách bán chạy nhất hôm nay để mượn thử với phí chỉ **2.000đ/ngày** không ạ?";
                }
                String recLines = myRecords.stream().limit(5).map(r -> String.format(
                        "- **#%s** — %s | Trạng thái: **%s** | Hạn trả: **%s**%s",
                        r.getBorrowCode(),
                        r.getBook() != null ? r.getBook().getTitle() : "Tài liệu",
                        r.getStatus(),
                        r.getDueDate(),
                        (r.getFineAmount() != null && r.getFineAmount() > 0) ? " | Phí phạt: **" + formatVnd(r.getFineAmount()) + "**" : ""
                )).collect(Collectors.joining("\n"));
                return "Dạ đây là tình trạng **phiếu mượn mới nhất** của **" + currentUser.getFullName() + "**:\n\n" + recLines +
                        "\n\nBạn có thể vào mục **Giỏ mượn** trên thanh header để bấm **Gia hạn +7 ngày** hoặc **Thanh toán SePay** ngay nhé!";

            case "SEPAY_ISSUE":
                return "Dạ mình hướng dẫn xử lý nhanh trường hợp **chuyển khoản SePay VietQR gặp sự cố**:\n\n" +
                        "- **Chuyển khoản xong nhưng chưa tự duyệt:** Kiểm tra lại đã ghi đúng mã nội dung `LIB...` và đúng số tiền chưa, chờ 15–30 giây rồi bấm nút **Kiểm tra trạng thái thanh toán**.\n" +
                        "- **Chuyển nhầm nội dung / thiếu hoặc thừa tiền:** Bạn **không cần chuyển lại ngay**. Hãy chụp ảnh biên lai ngân hàng kèm **Mã phiếu mượn** gửi về Hotline **" + phone + "** hoặc email **" + email + "** để nhân viên đối soát và duyệt thủ công trong vài phút.\n" +
                        "- **Thông tin tài khoản nhận chính thức:** Ngân hàng **" + bank + "** • STK **" + acc + "** • Chủ TK **" + owner + "**.";

            case "RETURN_DAMAGE":
                return "Dạ mình gửi **Chính sách Hủy đơn, Đổi trả & Hỏng/Mất sách** tại SmartLibrary:\n\n" +
                        "- **Hủy phiếu mượn:** Miễn phí khi phiếu còn ở trạng thái **Chờ duyệt (PENDING)** chưa thanh toán.\n" +
                        "- **Đổi sách lỗi:** Đổi bản in mới miễn phí trong **48 giờ** nếu sách bị lỗi in, rách trang hoặc thiếu trang từ kho.\n" +
                        "- **Làm hỏng nhẹ / bẩn sách:** Phụ thu phí bảo quản **20% – 30% giá bìa** tùy mức độ.\n" +
                        "- **Rách hỏng nặng hoặc mất sách:** Bồi hoàn **100% giá bìa thực tế** của sách (hoặc mua bản in mới đúng ấn bản thay thế).";

            case "OVERDUE_RENEW":
                return "Dạ về **Gia hạn & Phí quá hạn** tại SmartLibrary:\n\n" +
                        "- **Gia hạn online (+7 ngày):** Vào mục **Giỏ mượn (Sách của tôi)** → bấm **Gia hạn +7 ngày** trực tiếp trước khi hết hạn.\n" +
                        "- **Phí quá hạn:** **5.000đ / ngày** trễ hạn. Bạn có thể bấm nút **Thanh toán SePay** ngay trên phiếu quá hạn để quét mã VietQR tự động cập nhật trạng thái mà không cần ra quầy.";

            case "ACCOUNT_HELP":
                return "Dạ về **Tài khoản, Đăng nhập & Cộng tác viên**:\n\n" +
                        "- **Đăng nhập nhanh:** Hỗ trợ đăng nhập bằng Email/Mật khẩu hoặc **1 chạm với Google**.\n" +
                        "- **Quên mật khẩu hoặc tài khoản bị khóa:** Liên hệ Hotline **" + phone + "** hoặc email **" + email + "** kèm email đăng ký để Admin hỗ trợ mở khóa / cấp lại.\n" +
                        "- **Đăng ký làm Cộng tác viên (CTV):** Gửi họ tên + email về **" + email + "** để Quản trị viên tạo tài khoản CTV và phân quyền hỗ trợ kho sách.";

            case "BUY_POLICY":
                return "Dạ đây là **Hướng dẫn đặt mượn & Thanh toán tự động** tại SmartLibrary:\n\n" +
                        "- **Bước 1:** Tìm sách theo danh mục/từ khóa hoặc bấm trực tiếp vào thẻ sách gợi ý bên dưới.\n" +
                        "- **Bước 2:** Bấm **Mượn ngay**, chọn thời gian thuê linh hoạt **1 – 90 ngày** (chỉ **2.000đ/ngày**, gói chuẩn 14 ngày = **28.000đ**).\n" +
                        "- **Bước 3:** Quét mã **SePay VietQR** (" + bank + " - `" + acc + "` - " + owner + "), hệ thống tự duyệt phiếu sau 2–10 giây (hoặc chọn thanh toán tại quầy).\n" +
                        "- **Hạn mức:** Mượn tối đa **5 cuốn/tài khoản**, hỗ trợ gia hạn online **+7 ngày**.";

            default:
                List<Book> targetBooks = matchedBooks.isEmpty() ? topBooks.stream().limit(4).collect(Collectors.toList()) : matchedBooks;
                String bullets = targetBooks.stream()
                        .map(b -> String.format(
                                "- **\"%s\"** (%s) — Giá bìa: **%s** • Thuê **2.000đ/ngày** • Kệ **%s** • *%s*",
                                b.getTitle(),
                                b.getAuthor() != null ? b.getAuthor().getName() : "Nhiều tác giả",
                                formatVnd(b.getPrice()),
                                b.getShelfLocation() != null ? b.getShelfLocation() : "Khu A",
                                (b.getAvailableCopies() != null && b.getAvailableCopies() > 0)
                                        ? "Còn " + b.getAvailableCopies() + " cuốn"
                                        : "Tạm hết bản in"
                        ))
                        .collect(Collectors.joining("\n"));
                return "Dạ với yêu cầu **\"" + rawMessage + "\"**, mình lọc ra các đầu sách phù hợp nhất từ kho thực tế:\n\n" +
                        bullets + "\n\nBạn có thể bấm **Xem chi tiết** hoặc **Mượn ngay** trực tiếp trên thẻ sách bên dưới nhé!";
        }
    }

    private Double parsePriceValue(String numStr, String unit) {
        try {
            double val = Double.parseDouble(numStr.replace(",", "."));
            String u = unit == null ? "" : unit.toLowerCase(Locale.ROOT);
            if (u.startsWith("k") || u.contains("nghìn") || u.contains("nghin") || u.contains("ngàn") || u.contains("ngan")) {
                return val * 1000.0;
            }
            if (val < 1000) {
                return val * 1000.0; // e.g., "dưới 200" means 200k
            }
            return val;
        } catch (Exception e) {
            return null;
        }
    }

    private List<Book> findRelevantBooks(String query, boolean isPureGreeting) {
        if (isPureGreeting) {
            return bookRepository.findTop8ByOrderByRatingDesc().stream().limit(3).collect(Collectors.toList());
        }

        // 1. Detect budget/price & sort preferences
        Double maxPrice = null;
        Double minPrice = null;
        Matcher mUnder = PRICE_UNDER_PATTERN.matcher(query);
        if (mUnder.find()) {
            maxPrice = parsePriceValue(mUnder.group(1), mUnder.group(2));
        }
        Matcher mOver = PRICE_OVER_PATTERN.matcher(query);
        if (mOver.find()) {
            minPrice = parsePriceValue(mOver.group(1), mOver.group(2));
        }
        boolean wantCheapest = query.contains("rẻ nhất") || query.contains("re nhat") || query.contains("giá rẻ") || query.contains("giá thấp");
        boolean wantNewest = query.contains("mới nhất") || query.contains("moi nhat") || query.contains("mới về") || query.contains("2024") || query.contains("2025");
        boolean wantInStock = query.contains("còn hàng") || query.contains("còn sách") || query.contains("sẵn hàng");

        String cleaned = query.replaceAll("[^a-zA-Z0-9àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ\\s]", " ");
        String[] rawTokens = cleaned.split("\\s+");
        List<String> meaningfulKeywords = new ArrayList<>();
        for (String token : rawTokens) {
            String t = token.trim().toLowerCase(Locale.ROOT);
            if (t.length() >= 2 && !STOP_WORDS.contains(t) && !t.matches("^\\d+k?$")) {
                meaningfulKeywords.add(t);
            }
        }

        // Topic synonym expansion
        if (query.contains("code") || query.contains("it") || query.contains("cntt") || query.contains("phần mềm") || query.contains("web") || query.contains("java") || query.contains("spring")) {
            meaningfulKeywords.add("lập trình");
        }
        if (query.contains("ai") || query.contains("machine learning") || query.contains("dữ liệu") || query.contains("data")) {
            meaningfulKeywords.add("trí tuệ");
        }
        if (query.contains("bán hàng") || query.contains("kinh doanh") || query.contains("làm giàu") || query.contains("đầu tư") || query.contains("marketing") || query.contains("tài chính")) {
            meaningfulKeywords.add("kinh tế");
            meaningfulKeywords.add("khởi nghiệp");
        }
        if (query.contains("giao tiếp") || query.contains("thói quen") || query.contains("tâm lý") || query.contains("bản thân") || query.contains("đắc nhân tâm")) {
            meaningfulKeywords.add("kỹ năng");
        }
        if (query.contains("tiểu thuyết") || query.contains("văn học") || query.contains("truyện")) {
            meaningfulKeywords.add("văn học");
        }
        if (query.contains("lịch sử") || query.contains("triết học") || query.contains("binh pháp")) {
            meaningfulKeywords.add("lịch sử");
        }

        Map<Long, Book> candidateMap = new LinkedHashMap<>();
        for (String kw : meaningfulKeywords) {
            for (Book b : bookRepository.findBySemanticTerm(kw)) {
                candidateMap.putIfAbsent(b.getId(), b);
            }
        }

        // If user filtered by budget/newest/cheapest without matching a keyword, pull full catalog to filter accurately
        List<Book> pool = candidateMap.isEmpty() ? bookRepository.findAll() : new ArrayList<>(candidateMap.values());

        Double finalMaxPrice = maxPrice;
        Double finalMinPrice = minPrice;
        List<Book> filtered = pool.stream()
                .filter(b -> !wantInStock || (b.getAvailableCopies() != null && b.getAvailableCopies() > 0))
                .filter(b -> finalMaxPrice == null || (b.getPrice() != null && b.getPrice() <= finalMaxPrice))
                .filter(b -> finalMinPrice == null || (b.getPrice() != null && b.getPrice() >= finalMinPrice))
                .collect(Collectors.toList());

        if (filtered.isEmpty() && !pool.isEmpty()) {
            filtered = pool;
        }

        // Score & sort
        Map<Book, Integer> scores = new HashMap<>();
        for (Book book : filtered) {
            int score = 0;
            String title = (book.getTitle() != null ? book.getTitle() : "").toLowerCase(Locale.ROOT);
            String desc = (book.getDescription() != null ? book.getDescription() : "").toLowerCase(Locale.ROOT);
            String cat = (book.getCategory() != null ? book.getCategory().getName() : "").toLowerCase(Locale.ROOT);
            String author = (book.getAuthor() != null ? book.getAuthor().getName() : "").toLowerCase(Locale.ROOT);

            for (String kw : meaningfulKeywords) {
                if (title.contains(kw)) score += 7;
                if (cat.contains(kw)) score += 5;
                if (author.contains(kw)) score += 5;
                if (desc.contains(kw)) score += 2;
            }
            if (book.getAvailableCopies() != null && book.getAvailableCopies() > 0) {
                score += 2; // slightly prioritize in-stock books
            }
            scores.put(book, score);
        }

        Comparator<Book> cmp;
        if (wantCheapest) {
            cmp = Comparator.comparing((Book b) -> b.getPrice() != null ? b.getPrice() : Double.MAX_VALUE);
        } else if (wantNewest) {
            cmp = Comparator.comparing((Book b) -> b.getPublishYear() != null ? b.getPublishYear() : 0).reversed()
                    .thenComparing(Comparator.comparing((Book b) -> b.getRating() != null ? b.getRating() : 0.0).reversed());
        } else {
            cmp = Comparator.comparing((Book b) -> scores.getOrDefault(b, 0)).reversed()
                    .thenComparing(Comparator.comparing((Book b) -> b.getRating() != null ? b.getRating() : 0.0).reversed());
        }

        return filtered.stream().sorted(cmp).limit(6).collect(Collectors.toList());
    }

    private String getEffectiveGeminiApiKey(SystemSetting setting) {
        if (setting != null && setting.getGeminiApiKey() != null && !setting.getGeminiApiKey().trim().isEmpty()) {
            return setting.getGeminiApiKey().trim();
        }
        if (defaultEnvGeminiKey != null && !defaultEnvGeminiKey.trim().isEmpty()) {
            return defaultEnvGeminiKey.trim();
        }
        String sysEnv = System.getenv("GEMINI_API_KEY");
        return sysEnv != null ? sysEnv.trim() : "";
    }

    private String getEffectiveGeminiModel(SystemSetting setting) {
        if (setting != null && setting.getGeminiModel() != null && !setting.getGeminiModel().trim().isEmpty()) {
            return normalizeModelName(setting.getGeminiModel().trim());
        }
        return DEFAULT_MODEL;
    }

    private String getEffectiveSystemPrompt(SystemSetting setting) {
        if (setting != null && setting.getGeminiSystemPrompt() != null && !setting.getGeminiSystemPrompt().trim().isEmpty()) {
            return setting.getGeminiSystemPrompt().trim();
        }
        return "Bạn là Trợ lý Tư vấn Sách & CSKH thông minh 24/7 của Nhà Sách & Thư Viện Số SmartLibrary.";
    }

    public List<Book> recommendBooksByInterest(String interest) {
        return findRelevantBooks(interest.toLowerCase(Locale.ROOT), false);
    }

    private List<String> generateSuggestedTopics(String query, String intent) {
        List<String> topics = new ArrayList<>();
        if ("SEPAY_ISSUE".equals(intent) || "BUY_POLICY".equals(intent)) {
            topics.add("Chính sách đổi trả & hỏng mất sách thế nào?");
            topics.add("Cách gia hạn thêm 7 ngày online");
            topics.add("Gợi ý sách bán chạy giá dưới 200k");
        } else if ("RETURN_DAMAGE".equals(intent) || "OVERDUE_RENEW".equals(intent)) {
            topics.add("Kiểm tra sách tôi đang mượn & hạn trả");
            topics.add("Chuyển khoản SePay chưa duyệt phải làm sao?");
            topics.add("Hướng dẫn đặt mượn sách mới");
        } else if (query.contains("java") || query.contains("lập trình") || query.contains("code") || query.contains("ai")) {
            topics.add("Gợi ý sách CNTT & AI giá dưới 200k");
            topics.add("Hướng dẫn đặt mượn & thanh toán SePay VietQR");
            topics.add("Sách mới nhất năm 2023 – 2024");
        } else {
            topics.add("Gợi ý sách hay giá dưới 180k đang còn hàng");
            topics.add("Hướng dẫn đặt mượn & thanh toán SePay");
            topics.add("Chính sách quá hạn, đổi trả & hỏng mất sách");
            topics.add("Kiểm tra sách tôi đang mượn");
        }
        return topics;
    }
}
