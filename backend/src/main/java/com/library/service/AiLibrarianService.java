package com.library.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.library.dto.AiResponseDto;
import com.library.entity.Book;
import com.library.entity.BorrowRecord;
import com.library.entity.Category;
import com.library.entity.SystemSetting;
import com.library.entity.User;
import com.library.repository.BookRepository;
import com.library.repository.BorrowRecordRepository;
import com.library.repository.CategoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.Duration;
import java.util.*;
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

    public AiResponseDto chatWithAi(String userMessage) {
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
        User currentUser = null;
        List<BorrowRecord> myRecords = List.of();
        try {
            currentUser = authService.getCurrentUser();
            if (currentUser != null) {
                myRecords = borrowRecordRepository.findByUserIdOrderByBorrowDateDesc(currentUser.getId());
            }
        } catch (Exception ignored) {
        }

        String effectiveApiKey = getEffectiveGeminiApiKey(settings);
        String configuredModel = getEffectiveGeminiModel(settings);
        boolean geminiEnabled = settings == null || settings.isGeminiEnabled();

        // 3. Build rich RAG context books (up to 15 relevant + top books with real prices & stock)
        List<Book> ragBooks = new ArrayList<>(matchedBooks);
        for (Book tb : topCatalogBooks) {
            if (ragBooks.size() >= 15) break;
            if (ragBooks.stream().noneMatch(b -> Objects.equals(b.getId(), tb.getId()))) {
                ragBooks.add(tb);
            }
        }

        if (geminiEnabled && effectiveApiKey != null && !effectiveApiKey.isBlank()) {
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
                List<Book> booksToShow = pickBooksToDisplay(intent, matchedBooks, topCatalogBooks);
                return AiResponseDto.builder()
                        .reply(geminiReply.trim())
                        .recommendedBooks(booksToShow)
                        .suggestedTopics(suggestedTopics)
                        .build();
            }
        }

        // 4. Context-rich smart fallback (works even if LLM quota is exhausted)
        String fallbackReply = buildSmartFallbackReply(
                rawMessage,
                intent,
                matchedBooks,
                topCatalogBooks,
                settings,
                currentUser,
                myRecords
        );
        List<Book> fallbackBooks = pickBooksToDisplay(intent, matchedBooks, topCatalogBooks);

        return AiResponseDto.builder()
                .reply(fallbackReply)
                .recommendedBooks(fallbackBooks)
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

        LinkedHashSet<String> keysToTry = new LinkedHashSet<>();
        if (primaryKey != null && !primaryKey.isBlank()) {
            keysToTry.add(primaryKey.trim());
        }
        if (defaultEnvGeminiKey != null && !defaultEnvGeminiKey.isBlank()) {
            keysToTry.add(defaultEnvGeminiKey.trim());
        }

        String promptText = buildComprehensiveConsultantPrompt(
                userMessage, contextBooks, allCategories, settings, currentUser, myRecords, systemPrompt
        );

        for (String key : keysToTry) {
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
        ctx.append("=== THÔNG TIN CỬA HÀNG & CHÍNH SÁCH THỰC TẾ CỦA ").append(siteTitle.toUpperCase()).append(" ===\n");
        ctx.append("- Địa chỉ: ").append(address).append(" | Giờ mở cửa: ").append(hours).append("\n");
        ctx.append("- Hotline CSKH: ").append(phone).append(" | Email hỗ trợ: ").append(email).append("\n");
        ctx.append("- Biểu phí thuê sách: 2.000đ/ngày (Gói chuẩn ").append(defaultDays).append(" ngày = ").append(formatVnd(defaultDays * 2000.0)).append(", linh hoạt chọn từ 1 đến 90 ngày). Khách cũng xem được giá bìa & giá ưu đãi trực tiếp trên từng thẻ sách.\n");
        ctx.append("- Hạn mức mượn: Tối đa ").append(maxBooks).append(" cuốn/tài khoản cùng lúc.\n");
        ctx.append("- HƯỚNG DẪN ĐẶT MƯỢN / MUA HÀNG (4 BƯỚC):\n");
        ctx.append("  1. Tìm sách qua thanh tìm kiếm, danh mục hoặc bấm trực tiếp vào thẻ sách gợi ý.\n");
        ctx.append("  2. Đăng nhập tài khoản (Email/Mật khẩu hoặc bấm Đăng nhập nhanh với Google).\n");
        ctx.append("  3. Bấm nút \"Mượn ngay\" -> chọn ngày trả (1–90 ngày) -> chọn phương thức thanh toán.\n");
        ctx.append("  4. Thanh toán tự động qua SePay VietQR (").append(bank).append(" - STK: ").append(accNum).append(" - Chủ TK: ").append(accName).append(") với nội dung mã đơn `LIB...` điền sẵn -> hệ thống tự xác nhận trong 2–10 giây, hoặc chọn thanh toán trực tiếp tại quầy.\n");
        ctx.append("- XỬ LÝ SỰ CỐ THANH TOÁN SEPAY:\n");
        ctx.append("  * Chuyển khoản rồi chưa thấy duyệt: Kiểm tra đã nhập đúng mã `LIB...` và đúng số tiền chưa, chờ 15–30 giây và bấm nút \"Kiểm tra trạng thái\". Nếu quá 2 phút chưa khớp, gửi ảnh biên lai + mã phiếu cho Hotline ").append(phone).append(" hoặc ").append(email).append(" để Admin duyệt tay ngay.\n");
        ctx.append("  * Chuyển sai nội dung hoặc nhầm số tiền: KHÔNG cần chuyển lại ngay; liên hệ Hotline kèm mã giao dịch ngân hàng để đối soát (hoàn phần thừa hoặc hướng dẫn bù phần thiếu).\n");
        ctx.append("- CHÍNH SÁCH GIA HẠN, QUÁ HẠN, ĐỔI TRẢ & HỎNG/MẤT SÁCH:\n");
        ctx.append("  * Gia hạn online: Vào mục \"Giỏ mượn / Sách của tôi\" -> bấm \"Gia hạn +7 ngày\" (áp dụng trước khi quá hạn).\n");
        ctx.append("  * Quá hạn: Phí phạt 5.000đ/ngày; có thể bấm \"Thanh toán SePay\" ngay trong mục Sách của tôi để thanh toán online.\n");
        ctx.append("  * Hủy đơn & Đổi trả: Hủy miễn phí khi phiếu đang ở trạng thái Chờ duyệt (PENDING). Đổi bản in mới miễn phí trong 48h nếu sách lỗi in, thiếu trang hoặc rách do kho.\n");
        ctx.append("  * Hỏng/Mất sách: Hỏng nhẹ/bẩn trang phụ thu 20%–30% giá bìa; rách nặng không thể dùng hoặc mất sách bồi hoàn 100% giá bìa thực tế (hoặc mua bản mới tương đương).\n");
        ctx.append("  * Sách tạm hết hàng: Khuyên khách bấm nút Tim (Yêu thích) để lưu theo dõi và gợi ý ngay 2–3 cuốn tương đương đang còn trên kệ.\n");
        ctx.append("  * Tài khoản & Cộng tác viên: Hỗ trợ đăng nhập Google 1 chạm; quên mật khẩu/bị khóa liên hệ Hotline ").append(phone).append("; muốn làm Cộng tác viên gửi thông tin qua Email ").append(email).append(" để Admin cấp tài khoản & phân quyền.\n\n");

        if (!allCategories.isEmpty()) {
            ctx.append("DANH MỤC SẢN PHẨM HIỆN CÓ: ")
                    .append(allCategories.stream().map(Category::getName).collect(Collectors.joining(", ")))
                    .append(".\n\n");
        }

        // Logged-in customer personal status (if available)
        if (currentUser != null) {
            ctx.append("THÔNG TIN KHÁCH HÀNG ĐANG CHAT: ").append(currentUser.getFullName())
                    .append(" (").append(currentUser.getEmail()).append(").\n");
            if (myRecords.isEmpty()) {
                ctx.append("- Hiện khách hàng chưa có phiếu mượn nào.\n\n");
            } else {
                ctx.append("- Phiếu mượn gần đây của khách hàng:\n");
                for (BorrowRecord rec : myRecords.stream().limit(6).toList()) {
                    ctx.append(String.format(
                            "  * Mã #%s | Sách: \"%s\" | Trạng thái: %s | Ngày mượn: %s | Hạn trả: %s | Phí phạt: %s\n",
                            rec.getBorrowCode(),
                            rec.getBook() != null ? rec.getBook().getTitle() : "N/A",
                            rec.getStatus(),
                            rec.getBorrowDate(),
                            rec.getDueDate(),
                            formatVnd(rec.getFineAmount() != null ? rec.getFineAmount() : 0.0)
                    ));
                }
                ctx.append("\n");
            }
        } else {
            ctx.append("KHÁCH HÀNG CHƯA ĐĂNG NHẬP (nếu khách hỏi kiểm tra phiếu mượn cá nhân, hãy hướng dẫn bấm nút \"Tài khoản\" ở góc trên để đăng nhập trước).\n\n");
        }

        if (!contextBooks.isEmpty()) {
            ctx.append("DỮ LIỆU SẢN PHẨM / SÁCH THỰC TẾ TRONG KHO (CHỈ DÙNG DỮ LIỆU NÀY, KHÔNG BỊA TÊN SÁCH HOẶC GIÁ):\n");
            for (Book b : contextBooks) {
                int avail = b.getAvailableCopies() != null ? b.getAvailableCopies() : 0;
                int total = b.getTotalCopies() != null ? b.getTotalCopies() : avail;
                ctx.append(String.format(
                        "- Tên: \"%s\" | Tác giả: %s | NXB: %s | Danh mục: %s | Giá bìa: %s | Ebook: %s | Năm XB: %d | Tồn kho: %d/%d cuốn (%s) | Kệ: %s | Đánh giá: %.1f/5 | Mô tả: %s\n",
                        b.getTitle(),
                        b.getAuthor() != null ? b.getAuthor().getName() : "Nhiều tác giả",
                        b.getPublisher() != null ? b.getPublisher().getName() : "NXB Tổng Hợp",
                        b.getCategory() != null ? b.getCategory().getName() : "Tổng hợp",
                        formatVnd(b.getPrice()),
                        Boolean.TRUE.equals(b.getHasEbook())
                                ? "CÓ EBOOK ĐỌC NGAY (từ " + formatVnd(b.getEbookPrice()) + "/7 ngày, đọc thử " + (b.getEbookPreviewPages() != null ? b.getEbookPreviewPages() : 5) + " trang)"
                                : "Chỉ bản giấy",
                        b.getPublishYear() != null ? b.getPublishYear() : 2024,
                        avail,
                        total,
                        avail > 0 ? "CÒN HÀNG" : "TẠM HẾT",
                        b.getShelfLocation() != null ? b.getShelfLocation() : "Khu A",
                        b.getRating() != null ? b.getRating() : 4.8,
                        b.getDescription() != null ? b.getDescription() : "Sách chọn lọc."
                ));
            }
        }

        return String.format(
                "%s\n\n%s\n" +
                "CÂU HỎI CỦA KHÁCH HÀNG: \"%s\"\n\n" +
                "NGUYÊN TẮC BẮT BUỘC:\n" +
                "1. Đóng vai Trợ lý Tư vấn Bán hàng & CSKH thông minh của %s: trả lời đúng trọng tâm, thân thiện, giải quyết trọn vẹn mọi tình huống khách nêu.\n" +
                "2. Khi gợi ý sách: CHỈ gợi ý các đầu sách có thật trong danh sách kho ở trên; luôn nêu rõ **Giá bìa**, **Phí thuê (2.000đ/ngày = 28.000đ/14 ngày)**, **Tình trạng còn hàng**, **Vị trí kệ** và **lý do hợp nhu cầu/ngân sách**.\n" +
                "3. Nếu khách hỏi sách tạm hết hàng, báo rõ trạng thái và lập tức gợi ý sách cùng chủ đề đang CÒN HÀNG.\n" +
                "4. Nếu khách hỏi hướng dẫn mua/mượn, chính sách đổi trả, quá hạn, hỏng/mất sách, sự cố chuyển khoản SePay, hoặc tình trạng đơn của họ: trả lời cụ thể từng bước theo đúng chính sách thực tế ở trên.\n" +
                "5. Trình bày gọn gàng bằng Markdown (dùng `-` cho danh sách, `**in đậm**` điểm chính), độ dài vừa phải dễ đọc trên cả điện thoại.\n" +
                "6. Tuyệt đối KHÔNG nhắc tới Google, Gemini, OpenAI hay bất kỳ nhà cung cấp AI bên ngoài nào.",
                systemPrompt, ctx, userMessage, siteTitle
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
                "temperature", 0.65,
                "maxOutputTokens", 1024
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
