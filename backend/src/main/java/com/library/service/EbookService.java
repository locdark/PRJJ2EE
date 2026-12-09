package com.library.service;

import com.library.dto.SepayPaymentResponse;
import com.library.entity.*;
import com.library.repository.BookRepository;
import com.library.repository.BorrowRecordRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class EbookService {

    private final BookRepository bookRepository;
    private final BorrowRecordRepository borrowRecordRepository;
    private final PaymentService paymentService;
    private final PermissionService permissionService;

    @Value("${app.ebook.storage-dir:/app/ebook_storage}")
    private String storageDirPath;

    private Path getStorageDir() throws IOException {
        Path dir = Paths.get(storageDirPath);
        if (!Files.exists(dir)) {
            Files.createDirectories(dir);
        }
        return dir;
    }

    /**
     * Find an active, non-expired Ebook rental record for a user & book.
     */
    @Transactional(readOnly = true)
    public Optional<BorrowRecord> findActiveEbookRental(Long userId, Long bookId) {
        if (userId == null || bookId == null) return Optional.empty();
        LocalDate today = LocalDate.now();
        return borrowRecordRepository.findByUserIdOrderByBorrowDateDesc(userId).stream()
                .filter(r -> r.getBook() != null && Objects.equals(r.getBook().getId(), bookId))
                .filter(r -> "EBOOK".equalsIgnoreCase(r.getBorrowType()))
                .filter(r -> r.getStatus() == BorrowStatus.BORROWED)
                .filter(r -> r.getDueDate() == null || !r.getDueDate().isBefore(today))
                .findFirst();
    }

    public boolean hasFullReadAccess(User user, Long bookId) {
        if (user == null) return false;
        if (user.getRole() == Role.ROLE_ADMIN
                || user.getRole() == Role.ROLE_LIBRARIAN
                || permissionService.hasPermission(user, "BOOK_EDIT")) {
            return true;
        }
        return findActiveEbookRental(user.getId(), bookId).isPresent();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getEbookAccessInfo(Long bookId, User currentUser) {
        Book book = bookRepository.findById(bookId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đầu sách #" + bookId));

        boolean hasEbook = Boolean.TRUE.equals(book.getHasEbook())
                && book.getEbookFilePath() != null
                && Files.exists(Paths.get(book.getEbookFilePath()));

        Optional<BorrowRecord> activeRental = currentUser != null
                ? findActiveEbookRental(currentUser.getId(), bookId)
                : Optional.empty();
        boolean isStaffReader = currentUser != null && (
                currentUser.getRole() == Role.ROLE_ADMIN
                        || currentUser.getRole() == Role.ROLE_LIBRARIAN
                        || permissionService.hasPermission(currentUser, "BOOK_EDIT")
        );
        boolean fullAccess = hasEbook && (activeRental.isPresent() || isStaffReader);

        int previewPages = book.getEbookPreviewPages() != null && book.getEbookPreviewPages() > 0
                ? book.getEbookPreviewPages() : 5;
        int totalPages = book.getEbookTotalPages() != null && book.getEbookTotalPages() > 0
                ? book.getEbookTotalPages() : 12;
        double basePrice7d = book.getEbookPrice() != null && book.getEbookPrice() > 0
                ? book.getEbookPrice() : 15000.0;

        String watermark = currentUser != null
                ? String.format("%s • %s • SmartLibrary",
                    currentUser.getEmail(),
                    activeRental.map(BorrowRecord::getBorrowCode).orElse(isStaffReader ? "STAFF-ACCESS" : "PREVIEW"))
                : "BAN DOC THU • SmartLibrary (sanhoantien.click)";

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("bookId", book.getId());
        res.put("bookTitle", book.getTitle());
        res.put("hasEbook", hasEbook);
        res.put("hasFullAccess", fullAccess);
        res.put("isStaffAccess", isStaffReader);
        res.put("previewPages", Math.min(previewPages, totalPages));
        res.put("totalPages", totalPages);
        res.put("ebookPrice7d", basePrice7d);
        res.put("ebookPrice14d", Math.round(basePrice7d * 1.65 / 1000.0) * 1000.0);
        res.put("ebookPrice30d", Math.round(basePrice7d * 2.8 / 1000.0) * 1000.0);
        res.put("watermarkText", watermark);
        res.put("lastReadPage", activeRental.map(r -> r.getLastReadPage() != null ? r.getLastReadPage() : 1).orElse(1));
        res.put("dueDate", activeRental.map(r -> r.getDueDate() != null ? r.getDueDate().toString() : null).orElse(null));
        res.put("borrowCode", activeRental.map(BorrowRecord::getBorrowCode).orElse(null));
        res.put("recordId", activeRental.map(BorrowRecord::getId).orElse(null));
        return res;
    }

    /**
     * Streams either the full PDF (for paid/active renters & staff) or a server-sliced
     * preview PDF (strictly pages 1..previewPages) so unpaid clients never receive full content.
     */
    public byte[] loadProtectedPdfBytes(Long bookId, String requestedMode, User currentUser) throws IOException {
        Book book = bookRepository.findById(bookId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sách #" + bookId));

        if (!Boolean.TRUE.equals(book.getHasEbook()) || book.getEbookFilePath() == null) {
            throw new IllegalArgumentException("Đầu sách này chưa có phiên bản Ebook PDF.");
        }

        File pdfFile = new File(book.getEbookFilePath());
        if (!pdfFile.exists()) {
            throw new IllegalArgumentException("Tệp Ebook không tồn tại trên máy chủ.");
        }

        boolean wantFull = "full".equalsIgnoreCase(requestedMode);
        boolean canReadFull = hasFullReadAccess(currentUser, bookId);

        if (wantFull && !canReadFull) {
            throw new AccessDeniedException("Bạn cần thuê Ebook (hoặc gia hạn) để đọc toàn bộ nội dung sách này!");
        }

        if (wantFull && canReadFull) {
            return Files.readAllBytes(pdfFile.toPath());
        }

        // Preview mode: physically slice PDF on server to first N pages ONLY
        int maxPreview = book.getEbookPreviewPages() != null && book.getEbookPreviewPages() > 0
                ? book.getEbookPreviewPages() : 5;

        try (PDDocument fullDoc = Loader.loadPDF(pdfFile);
             PDDocument previewDoc = new PDDocument();
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            int limit = Math.min(maxPreview, fullDoc.getNumberOfPages());
            for (int i = 0; i < limit; i++) {
                previewDoc.importPage(fullDoc.getPage(i));
            }
            previewDoc.save(out);
            return out.toByteArray();
        }
    }

    /**
     * Creates a PENDING Ebook rental order + generates a SePay VietQR payment immediately.
     * Does NOT deduct physical book copies.
     */
    @Transactional
    public Map<String, Object> createEbookRentalOrder(Long bookId, int days, User user) {
        if (user == null) {
            throw new AccessDeniedException("Vui lòng đăng nhập để thuê Ebook!");
        }
        Book book = bookRepository.findById(bookId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sách #" + bookId));
        if (!Boolean.TRUE.equals(book.getHasEbook())) {
            throw new IllegalArgumentException("Sách này chưa có bản Ebook.");
        }

        int safeDays = (days == 7 || days == 14 || days == 30) ? days : Math.max(1, Math.min(90, days));
        double base7d = book.getEbookPrice() != null && book.getEbookPrice() > 0 ? book.getEbookPrice() : 15000.0;
        double amount;
        if (safeDays == 7) {
            amount = base7d;
        } else if (safeDays == 14) {
            amount = Math.round(base7d * 1.65 / 1000.0) * 1000.0;
        } else if (safeDays == 30) {
            amount = Math.round(base7d * 2.8 / 1000.0) * 1000.0;
        } else {
            amount = Math.max(10000.0, Math.round((safeDays * (base7d / 7.0)) / 1000.0) * 1000.0);
        }

        LocalDate today = LocalDate.now();
        String code = "EB-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        BorrowRecord record = BorrowRecord.builder()
                .borrowCode(code)
                .user(user)
                .book(book)
                .borrowDate(today)
                .dueDate(today.plusDays(safeDays))
                .status(BorrowStatus.PENDING)
                .borrowType("EBOOK")
                .lastReadPage(1)
                .fineAmount(0.0)
                .notes(String.format("Thuê Ebook %d ngày • %,.0f VNĐ • SePay VietQR", safeDays, amount))
                .build();

        BorrowRecord saved = borrowRecordRepository.save(record);
        SepayPaymentResponse sepay = paymentService.createSepayPayment(saved.getId(), amount, user);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("recordId", saved.getId());
        result.put("borrowCode", saved.getBorrowCode());
        result.put("days", safeDays);
        result.put("amount", amount);
        result.put("dueDate", saved.getDueDate().toString());
        result.put("sepay", sepay);
        return result;
    }

    /**
     * Save reader's last read page bookmark on their active Ebook rental.
     */
    @Transactional
    public Map<String, Object> updateBookmark(Long bookId, int page, User user) {
        if (user == null) {
            throw new AccessDeniedException("Vui lòng đăng nhập.");
        }
        int safePage = Math.max(1, page);
        Optional<BorrowRecord> active = findActiveEbookRental(user.getId(), bookId);
        if (active.isPresent()) {
            BorrowRecord rec = active.get();
            rec.setLastReadPage(safePage);
            borrowRecordRepository.save(rec);
            return Map.of("saved", true, "lastReadPage", safePage, "recordId", rec.getId());
        }
        return Map.of("saved", false, "lastReadPage", safePage);
    }

    /**
     * Admin / Collaborator upload of a real PDF Ebook file into private storage.
     */
    @Transactional
    public Map<String, Object> uploadEbookPdf(Long bookId, MultipartFile file, Double ebookPrice, Integer previewPages) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn tệp PDF Ebook để tải lên.");
        }
        byte[] bytes = file.getBytes();
        if (bytes.length < 5 || bytes[0] != '%' || bytes[1] != 'P' || bytes[2] != 'D' || bytes[3] != 'F') {
            throw new IllegalArgumentException("Tệp tải lên phải đúng định dạng PDF hợp lệ!");
        }

        Book book = bookRepository.findById(bookId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sách #" + bookId));

        int totalPages;
        try (PDDocument doc = Loader.loadPDF(bytes)) {
            totalPages = doc.getNumberOfPages();
        }
        if (totalPages <= 0) {
            throw new IllegalArgumentException("Tệp PDF không có trang nội dung nào.");
        }

        Path dir = getStorageDir();
        Path target = dir.resolve("book_" + bookId + ".pdf");
        Files.write(target, bytes);

        book.setHasEbook(true);
        book.setEbookFilePath(target.toAbsolutePath().toString());
        book.setEbookTotalPages(totalPages);
        if (ebookPrice != null && ebookPrice >= 5000) {
            book.setEbookPrice(ebookPrice);
        } else if (book.getEbookPrice() == null || book.getEbookPrice() <= 0) {
            book.setEbookPrice(15000.0);
        }
        if (previewPages != null && previewPages >= 1) {
            book.setEbookPreviewPages(Math.min(previewPages, totalPages));
        } else if (book.getEbookPreviewPages() == null || book.getEbookPreviewPages() <= 0) {
            book.setEbookPreviewPages(Math.min(5, totalPages));
        }
        bookRepository.save(book);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("bookId", book.getId());
        res.put("hasEbook", true);
        res.put("totalPages", totalPages);
        res.put("ebookPrice", book.getEbookPrice());
        res.put("previewPages", book.getEbookPreviewPages());
        res.put("fileSizeKb", Math.round(bytes.length / 1024.0));
        return res;
    }

    @Transactional
    public void removeEbook(Long bookId) throws IOException {
        Book book = bookRepository.findById(bookId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sách #" + bookId));
        if (book.getEbookFilePath() != null) {
            Files.deleteIfExists(Paths.get(book.getEbookFilePath()));
        }
        book.setHasEbook(false);
        book.setEbookFilePath(null);
        book.setEbookTotalPages(0);
        bookRepository.save(book);
    }

    /**
     * Generates clean 12-page sample PDF Ebooks for top featured books on first startup
     * so readers & clients can test Preview (5 pages) and Full Reader immediately.
     */
    @Transactional
    public void seedSampleEbooksIfNeeded() {
        try {
            long existingCount = bookRepository.findAll().stream()
                    .filter(b -> Boolean.TRUE.equals(b.getHasEbook())
                            && b.getEbookFilePath() != null
                            && Files.exists(Paths.get(b.getEbookFilePath())))
                    .count();
            if (existingCount >= 6) {
                return;
            }

            Path dir = getStorageDir();
            List<Book> topBooks = bookRepository.findTop8ByOrderByRatingDesc();
            int created = 0;
            for (Book book : topBooks) {
                if (Boolean.TRUE.equals(book.getHasEbook())
                        && book.getEbookFilePath() != null
                        && Files.exists(Paths.get(book.getEbookFilePath()))) {
                    continue;
                }
                Path pdfPath = dir.resolve("book_" + book.getId() + ".pdf");
                generateSamplePdfForBook(book, pdfPath);
                book.setHasEbook(true);
                book.setEbookFilePath(pdfPath.toAbsolutePath().toString());
                book.setEbookTotalPages(12);
                book.setEbookPreviewPages(5);
                book.setEbookPrice(15000.0);
                bookRepository.save(book);
                created++;
            }
            if (created > 0) {
                log.info("Generated {} sample 12-page PDF Ebooks in {}", created, dir.toAbsolutePath());
            }
        } catch (Exception e) {
            log.warn("Could not seed sample Ebooks: {}", e.getMessage());
        }
    }

    private void generateSamplePdfForBook(Book book, Path target) throws IOException {
        String title = toAscii(book.getTitle());
        String author = toAscii(book.getAuthor() != null ? book.getAuthor().getName() : "Nhieu tac gia");
        String category = toAscii(book.getCategory() != null ? book.getCategory().getName() : "Tong hop");
        String desc = toAscii(book.getDescription() != null ? book.getDescription() : "Tai lieu chuyen khao chon loc tai SmartLibrary.");
        String isbn = toAscii(book.getIsbn() != null ? book.getIsbn() : "978-604-000-000");

        PDType1Font fontBold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
        PDType1Font fontReg = new PDType1Font(Standard14Fonts.FontName.HELVETICA);

        String[] chapterTitles = {
                "Chuong 1: Tong quan & Tu duy nen tang",
                "Chuong 2: Kien truc cot loi & Nguyen ly thiet ke",
                "Chuong 3: Phan tich tinh huong thuc te",
                "Chuong 4: Phuong phap ap dung hieu qua cao",
                "Chuong 5: Cac sai lam thuong gap & Cach tranh",
                "Chuong 6: Toi uu hoa quy trinh & Hieu suat (Ban day du)",
                "Chuong 7: Nghien cuu tinh huong nang cao (Ban day du)",
                "Chuong 8: Chuan hoa he thong & Kiem thu (Ban day du)",
                "Chuong 9: Mo rong quy mo trong doanh nghiep (Ban day du)",
                "Chuong 10: Tong ket & Lo trinh thuc hanh 30 ngay (Ban day du)"
        };

        try (PDDocument doc = new PDDocument()) {
            // Page 1: Cover Page
            PDPage cover = new PDPage(PDRectangle.A4);
            doc.addPage(cover);
            try (PDPageContentStream cs = new PDPageContentStream(doc, cover)) {
                cs.setNonStrokingColor(0.79f, 0.13f, 0.15f);
                cs.addRect(0, 740, 595, 102);
                cs.fill();

                cs.beginText();
                cs.setNonStrokingColor(1f, 1f, 1f);
                cs.setFont(fontBold, 14);
                cs.newLineAtOffset(54, 795);
                cs.showText("SMARTLIBRARY DIGITAL EBOOK EDITION");
                cs.setFont(fontReg, 10);
                cs.newLineAtOffset(0, -18);
                cs.showText("Nha Sach & Thu Vien So • https://sanhoantien.click");
                cs.endText();

                cs.setNonStrokingColor(0.12f, 0.12f, 0.12f);
                drawWrappedText(cs, fontBold, 22, title, 54, 650, 480, 30);

                cs.beginText();
                cs.setFont(fontReg, 13);
                cs.newLineAtOffset(54, 540);
                cs.showText("Tac gia: " + author);
                cs.newLineAtOffset(0, -22);
                cs.showText("Chuyen nganh: " + category);
                cs.newLineAtOffset(0, -22);
                cs.showText("ISBN: " + isbn + "  |  Nam XB: " + (book.getPublishYear() != null ? book.getPublishYear() : 2024));
                cs.endText();

                drawWrappedText(cs, fontReg, 11, "Tom tat: " + desc, 54, 430, 480, 18);

                cs.beginText();
                cs.setNonStrokingColor(0.45f, 0.45f, 0.45f);
                cs.setFont(fontReg, 10);
                cs.newLineAtOffset(54, 70);
                cs.showText("Trang 1 / 12 • Ban quyen phat hanh so noi bo SmartLibrary");
                cs.endText();
            }

            // Page 2: Table of Contents
            PDPage toc = new PDPage(PDRectangle.A4);
            doc.addPage(toc);
            try (PDPageContentStream cs = new PDPageContentStream(doc, toc)) {
                cs.beginText();
                cs.setNonStrokingColor(0.79f, 0.13f, 0.15f);
                cs.setFont(fontBold, 18);
                cs.newLineAtOffset(54, 770);
                cs.showText("MUC LUC AN PHAM");
                cs.endText();

                float y = 730;
                for (int i = 0; i < chapterTitles.length; i++) {
                    cs.beginText();
                    cs.setNonStrokingColor(0.15f, 0.15f, 0.15f);
                    cs.setFont(i < 3 ? fontBold : fontReg, 11);
                    cs.newLineAtOffset(54, y);
                    cs.showText(chapterTitles[i] + "  ...............  Trang " + (i + 3));
                    cs.endText();
                    y -= 28;
                }

                cs.beginText();
                cs.setNonStrokingColor(0.45f, 0.45f, 0.45f);
                cs.setFont(fontReg, 10);
                cs.newLineAtOffset(54, 70);
                cs.showText("Trang 2 / 12 • 5 trang dau duoc doc thu mien phi");
                cs.endText();
            }

            // Pages 3..12: 10 Chapter Reading Pages
            for (int idx = 0; idx < chapterTitles.length; idx++) {
                int pageNum = idx + 3;
                PDPage p = new PDPage(PDRectangle.A4);
                doc.addPage(p);
                try (PDPageContentStream cs = new PDPageContentStream(doc, p)) {
                    cs.beginText();
                    cs.setNonStrokingColor(0.79f, 0.13f, 0.15f);
                    cs.setFont(fontBold, 15);
                    cs.newLineAtOffset(54, 770);
                    cs.showText(chapterTitles[idx]);
                    cs.endText();

                    cs.setStrokingColor(0.88f, 0.88f, 0.88f);
                    cs.moveTo(54, 756);
                    cs.lineTo(540, 756);
                    cs.stroke();

                    String body1 = "Trong chuong nay cua cuon \"" + title + "\", tac gia " + author
                            + " phan tich chuyen sau nhung nguyen tac quan trong nhat thuoc linh vuc " + category
                            + ". " + desc;
                    String body2 = "1. Muc tieu hoc tap: Hieu ro ban chat van de, nam vung khung tu duy he thong va biet cach chon giai phap phu hop voi ngu canh thuc te tai doanh nghiep hoac do an chuyen nganh.";
                    String body3 = "2. Diem nhan thuc chien: Moi khai niem deu di kem vi du minh hoa cu the, giup doc gia ap dung ngay sau khi doc xong tung phan ma khong bi roi ly thuyet.";
                    String body4 = "3. Bai tap & Ghi chu on tap: Hay tom tat 3 y chinh quan trong nhat cua chuong nay va doi chieu voi du an thuc te ban dang thuc hien. He thong SmartLibrary tu dong luu lai vi tri trang ban dang doc de tien tiep tuc bat cu luc nao.";

                    cs.setNonStrokingColor(0.16f, 0.16f, 0.16f);
                    float y = drawWrappedText(cs, fontReg, 11.5f, body1, 54, 725, 480, 19);
                    y = drawWrappedText(cs, fontReg, 11.5f, body2, 54, y - 16, 480, 19);
                    y = drawWrappedText(cs, fontReg, 11.5f, body3, 54, y - 16, 480, 19);
                    drawWrappedText(cs, fontReg, 11.5f, body4, 54, y - 16, 480, 19);

                    cs.beginText();
                    cs.setNonStrokingColor(0.45f, 0.45f, 0.45f);
                    cs.setFont(fontReg, 10);
                    cs.newLineAtOffset(54, 70);
                    cs.showText("Trang " + pageNum + " / 12 • " + title + (pageNum > 5 ? " [NOI DUNG BAN THUE DAY DU]" : " [DOC THU]"));
                    cs.endText();
                }
            }

            doc.save(target.toFile());
        }
    }

    private float drawWrappedText(PDPageContentStream cs, PDType1Font font, float fontSize, String text, float x, float startY, float maxWidth, float leading) throws IOException {
        String[] words = text.split("\\s+");
        StringBuilder line = new StringBuilder();
        float y = startY;
        for (String w : words) {
            String candidate = line.isEmpty() ? w : line + " " + w;
            float width = font.getStringWidth(candidate) / 1000f * fontSize;
            if (width > maxWidth && !line.isEmpty()) {
                cs.beginText();
                cs.setFont(font, fontSize);
                cs.newLineAtOffset(x, y);
                cs.showText(line.toString());
                cs.endText();
                y -= leading;
                line = new StringBuilder(w);
            } else {
                line = new StringBuilder(candidate);
            }
        }
        if (!line.isEmpty()) {
            cs.beginText();
            cs.setFont(font, fontSize);
            cs.newLineAtOffset(x, y);
            cs.showText(line.toString());
            cs.endText();
            y -= leading;
        }
        return y;
    }

    private String toAscii(String input) {
        if (input == null) return "";
        String norm = Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .replace('đ', 'd').replace('Đ', 'D')
                .replace("–", "-").replace("—", "-")
                .replace("“", "\"").replace("”", "\"")
                .replace("‘", "'").replace("’", "'");
        return norm.replaceAll("[^\\x20-\\x7E]", " ").replaceAll("\\s+", " ").trim();
    }
}

